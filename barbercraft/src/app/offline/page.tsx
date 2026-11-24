import { WifiOff } from "lucide-react";
import { OfflineRetryButton } from "@/components/shared/OfflineRetryButton";
import { copy } from "@/lib/copy";

export default function OfflinePage() {
  return (
    <main className="min-h-screen bg-[#FFF9F0] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E6DFD3] rounded-[12px] p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#1B1B1B]">
          <WifiOff className="w-6 h-6" strokeWidth={1.5} />
        </div>
        <h1 className="text-xl font-bold text-[#1B1B1B]">
          {copy.pwa.offlineTitle}
        </h1>
        <p className="text-sm text-[#5C5C5C] leading-relaxed">
          {copy.pwa.offlineDesc}
        </p>
        <div className="pt-2">
          <OfflineRetryButton />
        </div>
      </div>
    </main>
  );
}

