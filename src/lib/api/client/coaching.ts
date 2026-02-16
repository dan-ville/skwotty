import { BaseClient } from "./base";
import type { CoachClient as CoachClientType, InvitesData } from "../types";

export class CoachingClient extends BaseClient {
  listClients() {
    return this.get<CoachClientType[]>("/api/coaching/clients");
  }

  getInvites() {
    return this.get<InvitesData>("/api/coaching/invites");
  }

  invite(email: string) {
    return this.post<{ resent?: boolean }>("/api/coaching/invite", { email });
  }

  acceptInvite(id: string) {
    return this.post(`/api/coaching/invites/${id}/accept`);
  }

  declineInvite(id: string) {
    return this.post(`/api/coaching/invites/${id}/decline`);
  }
}
