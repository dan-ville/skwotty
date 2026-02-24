import { Share } from "@capacitor/share"
import { isNative } from "./usePlatform"

export function useNativeShare() {
  const share = async (options: { title?: string; text?: string; url?: string }) => {
    if (isNative()) {
      await Share.share(options)
    } else if (navigator.share) {
      await navigator.share(options)
    } else {
      // Fallback: copy to clipboard
      const text = options.url || options.text || ""
      await navigator.clipboard.writeText(text)
    }
  }

  const canShare = isNative() || !!navigator.share

  return { share, canShare }
}
