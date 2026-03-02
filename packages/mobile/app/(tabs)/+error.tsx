import { ErrorFallback } from "../../components/ui/error-boundary"

export default function TabError({ error, retry }: { error: Error; retry: () => void }) {
  return <ErrorFallback error={error} retry={retry} />
}
