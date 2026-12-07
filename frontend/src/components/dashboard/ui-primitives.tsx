"use client";

export function Summary({
  value,
  label,
  subtext,
  highlight = "normal",
}: {
  value: number | string;
  label: string;
  subtext?: string;
  highlight?: "normal" | "warning";
}) {
  return (
    <div
      className={`metric-cell ${
        highlight === "warning" ? "border-amber-300 bg-amber-50/40" : ""
      }`}
    >
      <strong className={highlight === "warning" ? "text-amber-700" : ""}>
        {value}
      </strong>
      <p className="mt-2 text-sm font-bold text-[#092b4c]">{label}</p>
      {subtext && (
        <p className="mt-1 text-xs leading-5 text-slate-500">{subtext}</p>
      )}
    </div>
  );
}

export function Field({
  name,
  label,
  ...props
}: {
  name: string;
  label: string;
  required?: boolean;
  type?: string;
  min?: string;
  max?: string;
  placeholder?: string;
  defaultValue?: string;
}) {
  return (
    <label className="text-sm font-semibold">
      {label}
      <input name={name} className="field-control mt-2 p-3" {...props} />
    </label>
  );
}
