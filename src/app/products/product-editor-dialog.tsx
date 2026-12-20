"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
import type { ProductRow } from "@/bridge/products";
import { insertProduct, updateProduct } from "@/bridge/products";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { parseCurrency } from "@/domain/money/currency";
import type { ProductWriteFormInput } from "@/domain/products/schemas";
import { productWriteSchema } from "@/domain/products/schemas";
import { useTranslations } from "@/i18n/hooks";
import { toastSuccess, toastTranslatedError } from "@/lib/app-toast";
import { currencyLabel } from "@/lib/format";
import { parseNumberInput } from "@/lib/number-input";
import { translateError } from "@/lib/translate-error";

interface ProductEditorDialogProps {
  initial: ProductRow | null;
  mode: "create" | "edit";
  onClose: () => void;
  onSaved: () => void;
  open: boolean;
}

const defaultFormValues: ProductWriteFormInput = {
  barcode: "",
  condition: "new",
  cost_price: 0,
  currency: "AFN",
  description: "",
  name: "",
  opening_qty: 0,
  sale_price: 0,
  sku: "",
};

export function ProductEditorDialog({
  open,
  mode,
  initial,
  onClose,
  onSaved,
}: ProductEditorDialogProps) {
  const t = useTranslations();
  const nameId = useId();
  const barcodeId = useId();
  const skuId = useId();
  const descriptionId = useId();
  const saleId = useId();
  const costId = useId();
  const conditionId = useId();
  const currencyId = useId();
  const openingId = useId();
  const formId = useId();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ProductWriteFormInput>({
    defaultValues: defaultFormValues,
    resolver: zodResolver(productWriteSchema),
  });

  const condition = watch("condition");
  const currency = watch("currency") ?? "AFN";
  const currencyChanged =
    mode === "edit" && initial ? initial.currency !== currency : false;
  const numberField = (name: keyof ProductWriteFormInput) =>
    register(name, {
      setValueAs: (value) => parseNumberInput(String(value)),
    });

  useEffect(() => {
    if (!open) {
      return;
    }
    setSubmitError(null);
    if (mode === "edit" && initial) {
      reset({
        barcode: initial.barcode ?? "",
        condition: initial.condition,
        cost_price: initial.cost_price,
        currency: parseCurrency(initial.currency),
        description: initial.description ?? "",
        name: initial.name,
        sale_price: initial.sale_price,
        sku: initial.sku ?? "",
      });
    } else {
      reset(defaultFormValues);
    }
  }, [open, mode, initial, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      if (mode === "create") {
        await insertProduct(values);
      } else if (initial) {
        await updateProduct({ ...values, id: initial.id });
      }
      toastSuccess(
        t(mode === "create" ? "common.toast.created" : "common.toast.updated")
      );
      onSaved();
      onClose();
    } catch (e: unknown) {
      toastTranslatedError(t, e);
      const msg = e instanceof Error ? e.message : String(e);
      setSubmitError(translateError(t, msg));
    }
  });

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      open={open}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? t("products.add") : t("common.edit")}
          </DialogTitle>
        </DialogHeader>

        {submitError ? (
          <Alert variant="destructive">
            <AlertDescription>{submitError}</AlertDescription>
          </Alert>
        ) : null}

        <form id={formId} onSubmit={onSubmit}>
          <FieldGroup>
            <Field>
              <Label htmlFor={nameId}>{t("common.name")}</Label>
              <Input
                aria-invalid={Boolean(errors.name)}
                dir="auto"
                id={nameId}
                {...register("name")}
              />
              {errors.name?.message ? (
                <p className="text-destructive text-sm" role="alert">
                  {translateError(t, errors.name.message)}
                </p>
              ) : null}
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <Label htmlFor={barcodeId}>{t("products.barcode")}</Label>
                <Input
                  dir="ltr"
                  id={barcodeId}
                  spellCheck={false}
                  {...register("barcode")}
                />
                <p className="text-muted-foreground text-xs">
                  {t("products.barcodeHint")}
                </p>
              </Field>
              <Field>
                <Label htmlFor={skuId}>{t("products.sku")}</Label>
                <Input
                  dir="ltr"
                  id={skuId}
                  spellCheck={false}
                  {...register("sku")}
                />
              </Field>
            </div>
            <Field>
              <Label htmlFor={currencyId}>{t("products.currency")}</Label>
              <Select
                onValueChange={(value) =>
                  setValue("currency", parseCurrency(value))
                }
                value={currency}
              >
                <SelectTrigger id={currencyId}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="AFN">{t("currency.AFN")}</SelectItem>
                  <SelectItem value="USD">{t("currency.USD")}</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-muted-foreground text-xs">
                {currencyChanged
                  ? t("products.currencyChangedHint")
                  : t("products.currencyHint")}
              </p>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <Label htmlFor={saleId}>
                  {t("products.salePriceIn", {
                    currency: currencyLabel(currency),
                  })}
                </Label>
                <Input
                  id={saleId}
                  min={0}
                  step="0.01"
                  type="number"
                  {...numberField("sale_price")}
                />
              </Field>
              <Field>
                <Label htmlFor={costId}>
                  {t("products.costPriceIn", {
                    currency: currencyLabel(currency),
                  })}
                </Label>
                <Input
                  id={costId}
                  min={0}
                  step="0.01"
                  type="number"
                  {...numberField("cost_price")}
                />
              </Field>
            </div>
            {mode === "create" ? (
              <Field>
                <Label htmlFor={openingId}>{t("products.openingQty")}</Label>
                <Input
                  id={openingId}
                  min={0}
                  type="number"
                  {...numberField("opening_qty")}
                />
                <p className="text-muted-foreground text-xs">
                  {t("products.openingQtyHint")}
                </p>
              </Field>
            ) : (
              <p className="text-muted-foreground text-sm">
                {t("products.onHand")}: {initial?.on_hand_qty ?? 0}{" "}
                <span className="text-xs">{t("products.onHandEditHint")}</span>
              </p>
            )}
            <Field>
              <Label htmlFor={conditionId}>
                {t("products.condition.label")}
              </Label>
              <Select
                onValueChange={(value) =>
                  setValue("condition", value === "used" ? "used" : "new")
                }
                value={condition}
              >
                <SelectTrigger id={conditionId}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">
                    {t("products.condition.new")}
                  </SelectItem>
                  <SelectItem value="used">
                    {t("products.condition.used")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <Label htmlFor={descriptionId}>{t("products.description")}</Label>
              <Textarea
                dir="auto"
                id={descriptionId}
                rows={2}
                {...register("description")}
              />
            </Field>
          </FieldGroup>
        </form>

        <DialogFooter>
          <Button onClick={onClose} type="button" variant="outline">
            {t("common.cancel")}
          </Button>
          <Button disabled={isSubmitting} form={formId} type="submit">
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
