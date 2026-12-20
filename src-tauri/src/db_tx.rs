//! Sticky-connection `SQLite` transactions.
//!
//! `tauri-plugin-sql` uses a sqlx pool: each `execute` / `select` may use a
//! different connection, so JS-side `BEGIN` / `COMMIT` is broken. These commands
//! hold one `rusqlite` connection for the whole transaction.
//! Ported from mudir-petroleum.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use base64::Engine;
use rusqlite::types::Value as SqlValue;
use rusqlite::{params_from_iter, Connection};
use serde_json::{Map, Number, Value as JsonValue};
use tauri::{AppHandle, State};

use crate::resolve_mudir_db_path;

pub struct DbTxState(pub Mutex<HashMap<String, Connection>>);

impl Default for DbTxState {
  fn default() -> Self {
    Self(Mutex::new(HashMap::new()))
  }
}

fn new_tx_id() -> String {
  let nanos = SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map_or(0, |d| d.as_nanos());
  let salt: u64 = rand::random();
  format!("tx-{nanos:x}-{salt:x}")
}

fn rewrite_placeholders(sql: &str) -> String {
  let mut out = String::with_capacity(sql.len());
  let chars: Vec<char> = sql.chars().collect();
  let mut i = 0;
  while i < chars.len() {
    if chars[i] == '$' && i + 1 < chars.len() && chars[i + 1].is_ascii_digit() {
      out.push('?');
      i += 1;
      while i < chars.len() && chars[i].is_ascii_digit() {
        out.push(chars[i]);
        i += 1;
      }
    } else {
      out.push(chars[i]);
      i += 1;
    }
  }
  out
}

fn to_sql_value(value: &JsonValue) -> SqlValue {
  match value {
    JsonValue::Null => SqlValue::Null,
    JsonValue::Bool(flag) => SqlValue::Integer(i64::from(*flag)),
    JsonValue::Number(number) => {
      if let Some(int) = number.as_i64() {
        SqlValue::Integer(int)
      } else if let Some(uint) = number.as_u64() {
        match i64::try_from(uint) {
          Ok(int) => SqlValue::Integer(int),
          Err(_) =>
          {
            #[allow(clippy::cast_precision_loss)]
            SqlValue::Real(uint as f64)
          }
        }
      } else if let Some(real) = number.as_f64() {
        SqlValue::Real(real)
      } else {
        SqlValue::Null
      }
    }
    JsonValue::String(text) => SqlValue::Text(text.clone()),
    other => SqlValue::Text(other.to_string()),
  }
}

fn sql_value_to_json(value: SqlValue) -> JsonValue {
  match value {
    SqlValue::Null => JsonValue::Null,
    SqlValue::Integer(int) => JsonValue::Number(Number::from(int)),
    SqlValue::Real(real) => Number::from_f64(real).map_or(JsonValue::Null, JsonValue::Number),
    SqlValue::Text(text) => JsonValue::String(text),
    SqlValue::Blob(bytes) => {
      JsonValue::String(base64::engine::general_purpose::STANDARD.encode(bytes))
    }
  }
}

fn open_tx_connection(app: &AppHandle) -> Result<Connection, String> {
  let path = resolve_mudir_db_path(app)?;
  let conn = Connection::open(path).map_err(|e| e.to_string())?;
  conn
    .busy_timeout(std::time::Duration::from_secs(5))
    .map_err(|e| e.to_string())?;
  conn
    .execute_batch("PRAGMA foreign_keys = ON;")
    .map_err(|e| e.to_string())?;
  Ok(conn)
}

fn row_to_map(
  row: &rusqlite::Row<'_>,
  column_names: &[String],
) -> Result<Map<String, JsonValue>, String> {
  let mut map = Map::new();
  for (index, name) in column_names.iter().enumerate() {
    let value: SqlValue = row.get(index).map_err(|e| e.to_string())?;
    map.insert(name.clone(), sql_value_to_json(value));
  }
  Ok(map)
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TxExecuteResult {
  pub rows_affected: u64,
  pub last_insert_id: i64,
}

/// Rolls back every open transaction and returns how many there were.
///
/// The webview calls this once per page load. A reload in the middle of a
/// transaction leaves its connection holding the `BEGIN IMMEDIATE` write lock,
/// and every later write would then fail with `SQLITE_BUSY`.
#[tauri::command(async)]
pub fn db_tx_abort_all(state: State<'_, DbTxState>) -> Result<usize, String> {
  let mut guard = state
    .0
    .lock()
    .map_err(|_| "db tx lock poisoned".to_string())?;
  let count = guard.len();
  for (_, conn) in guard.drain() {
    // Closing the connection would roll back too; do it explicitly.
    let _ = conn.execute_batch("ROLLBACK;");
  }
  Ok(count)
}

#[tauri::command(async)]
pub fn db_tx_begin(app: AppHandle, state: State<'_, DbTxState>) -> Result<String, String> {
  let conn = open_tx_connection(&app)?;
  conn
    .execute_batch("BEGIN IMMEDIATE;")
    .map_err(|e| e.to_string())?;
  let tx_id = new_tx_id();
  let mut guard = state
    .0
    .lock()
    .map_err(|_| "db tx lock poisoned".to_string())?;
  guard.insert(tx_id.clone(), conn);
  Ok(tx_id)
}

#[tauri::command(async)]
pub fn db_tx_execute(
  state: State<'_, DbTxState>,
  tx_id: String,
  query: String,
  values: Vec<JsonValue>,
) -> Result<TxExecuteResult, String> {
  let mut guard = state
    .0
    .lock()
    .map_err(|_| "db tx lock poisoned".to_string())?;
  let conn = guard
    .get_mut(&tx_id)
    .ok_or_else(|| format!("unknown transaction: {tx_id}"))?;
  let sql = rewrite_placeholders(&query);
  let params: Vec<SqlValue> = values.iter().map(to_sql_value).collect();
  let rows_affected = conn
    .execute(&sql, params_from_iter(params))
    .map_err(|e| e.to_string())? as u64;
  Ok(TxExecuteResult {
    rows_affected,
    last_insert_id: conn.last_insert_rowid(),
  })
}

#[tauri::command(async)]
pub fn db_tx_select(
  state: State<'_, DbTxState>,
  tx_id: String,
  query: String,
  values: Vec<JsonValue>,
) -> Result<Vec<Map<String, JsonValue>>, String> {
  let mut guard = state
    .0
    .lock()
    .map_err(|_| "db tx lock poisoned".to_string())?;
  let conn = guard
    .get_mut(&tx_id)
    .ok_or_else(|| format!("unknown transaction: {tx_id}"))?;
  let sql = rewrite_placeholders(&query);
  let params: Vec<SqlValue> = values.iter().map(to_sql_value).collect();
  let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
  let column_names: Vec<String> = stmt.column_names().map(str::to_string).collect();
  let mut rows = stmt
    .query(params_from_iter(params))
    .map_err(|e| e.to_string())?;
  let mut out = Vec::new();
  while let Some(row) = rows.next().map_err(|e| e.to_string())? {
    out.push(row_to_map(row, &column_names)?);
  }
  Ok(out)
}

#[tauri::command(async)]
pub fn db_tx_commit(state: State<'_, DbTxState>, tx_id: String) -> Result<(), String> {
  let mut guard = state
    .0
    .lock()
    .map_err(|_| "db tx lock poisoned".to_string())?;
  let conn = guard
    .remove(&tx_id)
    .ok_or_else(|| format!("unknown transaction: {tx_id}"))?;
  conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
  Ok(())
}

#[tauri::command(async)]
pub fn db_tx_rollback(state: State<'_, DbTxState>, tx_id: String) -> Result<(), String> {
  let mut guard = state
    .0
    .lock()
    .map_err(|_| "db tx lock poisoned".to_string())?;
  let Some(conn) = guard.remove(&tx_id) else {
    return Ok(());
  };
  let _ = conn.execute_batch("ROLLBACK;");
  Ok(())
}

#[cfg(test)]
mod tests {
  use super::rewrite_placeholders;

  #[test]
  fn rewrites_numbered_placeholders_for_rusqlite() {
    assert_eq!(
      rewrite_placeholders("UPDATE t SET a = $1, b = $10 WHERE c = '$x'"),
      "UPDATE t SET a = ?1, b = ?10 WHERE c = '$x'"
    );
  }
}
