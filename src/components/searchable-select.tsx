"use client";

import { CheckIcon, ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTranslations } from "@/i18n/hooks";
import { cn } from "@/lib/utils";

export interface SearchableOption {
  /** Second line under the label in the list. */
  hint?: ReactNode;
  /** Extra text that should match the search (phone, description…). */
  keywords?: string[];
  label: string;
  value: string;
}

interface SearchableSelectProps {
  className?: string;
  disabled?: boolean;
  /** Shown when the search finds nothing. */
  emptyText?: string;
  id?: string;
  /** Adds a first row that clears the choice (value ""). */
  noneLabel?: string;
  onValueChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  value: string;
}

interface NamedRow {
  description?: string | null;
  id: string;
  name: string;
  phone?: string | null;
}

const toOption = (row: NamedRow, hint?: string | null): SearchableOption => ({
  hint: hint || undefined,
  keywords: [row.phone, row.description].filter((text): text is string =>
    Boolean(text)
  ),
  label: row.name,
  value: row.id,
});

/** Customers and suppliers: searchable by name or phone, phone shown below. */
export const customerOptions = (rows: NamedRow[]): SearchableOption[] =>
  rows.map((row) => toOption(row, row.phone));

export const supplierOptions = customerOptions;

/** Products: searchable by name or description. */
export const productOptions = (rows: NamedRow[]): SearchableOption[] =>
  rows.map((row) => toOption(row));

// Each item's cmdk value is its id (so two options with the same name still
// select the right one), but searching looks only at the keywords: matching
// ids would let "07" find customers whose UUID happens to contain 0…7.
const NONE_VALUE = "__none__";
const WHITESPACE = /\s+/u;
const EASTERN_DIGITS = /[۰-۹٠-٩]/gu;
const ARABIC_YEH = /ي/gu;
const ARABIC_KAF = /ك/gu;

/** Lowercase; Persian/Arabic digits → 0-9; Arabic ي/ك → Persian ی/ک. */
const normalizeSearch = (text: string): string =>
  text
    .toLowerCase()
    .replace(EASTERN_DIGITS, (digit) => {
      const code = digit.charCodeAt(0);
      return String(code - (code >= 0x06_f0 ? 0x06_f0 : 0x06_60));
    })
    .replace(ARABIC_YEH, "ی")
    .replace(ARABIC_KAF, "ک");

/** cmdk filter: every typed word must appear in the option's keywords. */
const matchKeywords = (
  _value: string,
  search: string,
  keywords?: string[]
): number => {
  const words = normalizeSearch(search).split(WHITESPACE).filter(Boolean);
  if (words.length === 0) {
    return 1;
  }
  const haystack = normalizeSearch((keywords ?? []).join(" "));
  return words.every((word) => haystack.includes(word)) ? 1 : 0;
};

/** A dropdown with a search box, for lists that can grow long (customers, suppliers, products). */
export function SearchableSelect({
  className,
  disabled = false,
  emptyText,
  id,
  noneLabel,
  onValueChange,
  options,
  placeholder,
  searchPlaceholder,
  value,
}: SearchableSelectProps) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  // An id that is not in the list (still loading, or an old record) shows
  // the placeholder rather than a blank box.
  const triggerLabel = selected?.label ?? placeholder ?? "";

  const choose = (next: string) => {
    onValueChange(next);
    setOpen(false);
  };

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-expanded={open}
          className={cn(
            "bg-input/50 hover:bg-input/50 h-9 w-full justify-between gap-1.5 rounded-3xl border border-transparent px-3 font-normal",
            !selected && "text-muted-foreground",
            className
          )}
          disabled={disabled}
          id={id}
          role="combobox"
          type="button"
          variant="outline"
        >
          <span className="truncate">{triggerLabel}</span>
          <ChevronDownIcon
            aria-hidden
            className="text-muted-foreground size-4 shrink-0"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="p-0">
        <Command filter={matchKeywords}>
          <CommandInput placeholder={searchPlaceholder ?? t("common.search")} />
          <CommandList>
            <CommandEmpty>{emptyText ?? t("common.noResults")}</CommandEmpty>
            <CommandGroup>
              {noneLabel ? (
                <CommandItem
                  keywords={[noneLabel]}
                  onSelect={() => choose("")}
                  value={NONE_VALUE}
                >
                  <span className="flex-1">{noneLabel}</span>
                  {value ? null : <CheckIcon aria-hidden className="size-4" />}
                </CommandItem>
              ) : null}
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  keywords={[option.label, ...(option.keywords ?? [])]}
                  onSelect={() => choose(option.value)}
                  value={option.value}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{option.label}</div>
                    {option.hint ? (
                      <div className="text-muted-foreground truncate text-xs">
                        {option.hint}
                      </div>
                    ) : null}
                  </div>
                  {option.value === value ? (
                    <CheckIcon aria-hidden className="size-4 shrink-0" />
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
