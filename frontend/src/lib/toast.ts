let current: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const watchers = new Set<() => void>();
const set = (v: string | null) => {
  current = v;
  watchers.forEach((w) => w());
};

export const readToast = () => current;
export const watchToast = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};
export const closeToast = () => set(null);
export function showDone(txHash: string) {
  clearTimeout(timer);
  set(txHash);
  timer = setTimeout(closeToast, 20_000);
}
