import { MessageCircle } from "lucide-react";

/**
 * Floating "chat on WhatsApp" button (shown only when the owner set a support number).
 * Computers: the "Ask on WhatsApp" pill in the bottom-right corner, with the chat guide above it.
 * Phones and tablets: hidden, because the bottom bar has its own WhatsApp tab (globals.css, .store-shell).
 */
export function WhatsAppFloat({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with Sanchari on WhatsApp"
      data-float-button=""
      data-whatsapp-float=""
      title="Ask on WhatsApp"
      className="fixed right-[calc(1rem+2px)] bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#1fa855] text-white shadow-[0_8px_20px_-10px_rgb(31_168_85/0.6)] ring-2 ring-white/80 transition hover:-translate-y-0.5 hover:bg-[#178f47] sm:right-6 sm:bottom-6"
    >
      {/* A small round icon, not a big labelled pill: "Book" stays the strongest button on every page. */}
      <MessageCircle className="h-5 w-5" aria-hidden="true" />
    </a>
  );
}
