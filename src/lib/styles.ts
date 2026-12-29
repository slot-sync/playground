/** 跨组件复用的类名串（表单控件、标签、卡片内排版）。 */

export const inputClass =
  'h-8 w-full min-w-0 rounded-[8px] border border-input bg-background px-2.5 text-[13px] outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 focus:border-ring focus:ring-[3px] focus:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60';

export const monoInputClass = `${inputClass} font-mono text-[12.5px]`;

export const selectClass =
  'h-7 w-full appearance-none rounded-[6px] border border-input bg-background py-0 pr-6 pl-2 text-[12px] outline-none transition-[border-color,box-shadow] focus:border-ring focus:ring-[3px] focus:ring-ring/20';

export const labelClass = 'text-[12.5px] font-medium text-foreground';

export const fieldLabelClass = 'text-[12px] font-medium text-muted-foreground';

export const hintClass = 'text-[12px] leading-relaxed text-muted-foreground';

export const cardPadClass = 'p-4 sm:p-[18px]';

export const codeShellClass =
  'overflow-hidden rounded-[8px] border border-code-border bg-code-bg';
