"use client";

import { useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  helperText?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

export function FormField({
  label,
  htmlFor,
  required,
  helperText,
  error,
  children,
  className = "",
}: FormFieldProps) {
  return (
    <div className={className}>
      <label
        htmlFor={htmlFor}
        className="block text-sm font-medium text-[#172E23]"
      >
        {label}
        {required && <span className="ml-0.5 text-red-700">*</span>}
      </label>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">
          {error}
        </p>
      ) : helperText ? (
        <p className="mt-1.5 text-xs text-[#828D6C]">{helperText}</p>
      ) : null}
    </div>
  );
}

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

export function TextInput({
  error,
  className = "",
  ...props
}: TextInputProps) {
  return (
    <input
      className={`h-11 w-full rounded-full border bg-[#F5F4EE]/60 px-5 text-sm text-[#202520] transition-colors placeholder:text-[#202520]/45 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
        error
          ? "border-red-700/60 focus:border-red-700"
          : "border-[#172E23]/20 focus:border-[#172E23]"
      } ${className}`}
      {...props}
    />
  );
}

export function DateInput(props: TextInputProps) {
  return <TextInput type="date" {...props} />;
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export function Textarea({
  error,
  className = "",
  ...props
}: TextareaProps) {
  return (
    <textarea
      className={`w-full rounded-2xl border bg-[#F5F4EE]/60 px-4 py-3 text-sm text-[#202520] transition-colors placeholder:text-[#202520]/45 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
        error
          ? "border-red-700/60 focus:border-red-700"
          : "border-[#172E23]/20 focus:border-[#172E23]"
      } ${className}`}
      {...props}
    />
  );
}

export function PasswordInput({
  error,
  className = "",
  ...props
}: Omit<TextInputProps, "type">) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        type={visible ? "text" : "password"}
        className={`h-11 w-full rounded-full border bg-[#F5F4EE]/60 pr-11 pl-5 text-sm text-[#202520] transition-colors placeholder:text-[#202520]/45 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
          error
            ? "border-red-700/60 focus:border-red-700"
            : "border-[#172E23]/20 focus:border-[#172E23]"
        } ${className}`}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1.5 text-[#828D6C] hover:text-[#172E23]"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: ReactNode;
}

export function Checkbox({ label, className = "", ...props }: CheckboxProps) {
  return (
    <label className={`inline-flex cursor-pointer items-start gap-2.5 text-sm text-[#202520] ${className}`}>
      <input
        type="checkbox"
        className="mt-1 h-4 w-4 shrink-0 accent-[#172E23]"
        {...props}
      />
      <span>{label}</span>
    </label>
  );
}

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
}

export function RadioGroup({
  name,
  value,
  onValueChange,
  options,
  className = "",
}: {
  name: string;
  value: string;
  onValueChange: (value: string) => void;
  options: RadioOption[];
  className?: string;
}) {
  return (
    <div role="radiogroup" className={`space-y-2 ${className}`}>
      {options.map((opt) => (
        <label
          key={opt.value}
          className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
            value === opt.value
              ? "border-[#172E23] bg-[#DCEB97]/25 text-[#172E23]"
              : "border-[#172E23]/15 bg-white text-[#202520] hover:bg-[#F5F4EE]"
          }`}
        >
          <input
            type="radio"
            name={name}
            value={opt.value}
            checked={value === opt.value}
            onChange={() => onValueChange(opt.value)}
            className="mt-1 h-4 w-4 shrink-0 accent-[#172E23]"
          />
          <div>
            <div className="font-medium">{opt.label}</div>
            {opt.description && (
              <div className="text-xs text-[#828D6C]">{opt.description}</div>
            )}
          </div>
        </label>
      ))}
    </div>
  );
}
