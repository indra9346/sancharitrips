import { MessageCircle } from "lucide-react";
import Image from "next/image";

/**
 * "Site under maintenance": one small strip under the menu on every page, so the trips stay the
 * main thing. Words and on/off: Admin → Overview → Database & hosting.
 */
export function MaintenanceNotice({ title, message, back, whatsappUrl, paused }: { title: string; message: string; back: string; whatsappUrl: string | null; paused: boolean }) {
  return (
    <aside data-maintenance="" aria-label="Maintenance notice" className="bg-[#0b2530] text-white">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 py-2 sm:gap-4 sm:px-6">
        <span className="relative block w-12 shrink-0 sm:w-14">
          <Image src="/maintenance/emblem.webp" alt="" width={56} height={64} loading="eager" className="maint-emblem h-auto w-full" />
          <span aria-hidden="true" className="maint-glow" />
        </span>
        <div className="min-w-0 flex-1 leading-snug">
          <p className="text-sm font-semibold sm:text-base">{title}</p>
          <p className="hidden text-sm text-[#d5e4e6] md:block">{message}</p>
          {back && <p className="text-[13px] font-semibold text-[#ffc79f] sm:text-sm">{back}</p>}
        </div>
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#167a3c] px-3.5 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-[#11632f] sm:px-5"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> <span className="sm:hidden">WhatsApp</span>
            <span className="hidden sm:inline">{paused ? "Book on WhatsApp" : "WhatsApp us"}</span>
          </a>
        )}
      </div>
    </aside>
  );
}
