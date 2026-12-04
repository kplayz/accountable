import { Toaster as Sonner } from "sonner";

/** Messages in a white panel, bottom right. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-[356px] items-start gap-3 rounded-control bg-panel px-4 py-3 text-body text-ink shadow-pop",
          title: "font-medium",
          error: "[&_[data-icon]]:text-rasp-ink",
          success: "[&_[data-icon]]:text-sea-ink",
        },
      }}
    />
  );
}
