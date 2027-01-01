import { cn } from "@telecaller/lib/utils";
import type { InputHTMLAttributes, TextareaHTMLAttributes, SelectHTMLAttributes } from "react";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] sm:min-h-10 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] sm:min-h-10 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 min-h-[96px]",
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] sm:min-h-10 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100",
        className,
      )}
      {...props}
    />
  );
}

export function Label({ children }: { children: string }) {
  return <label className="mb-1 block text-[13px] font-semibold text-slate-700">{children}</label>;
}
