import type { ClientDetail } from "@/lib/api/types"
import { ProgramCalendar } from "../program-calendar"

export function ProgramTab({ detail }: { detail: ClientDetail }) {
  return <ProgramCalendar detail={detail} />
}
