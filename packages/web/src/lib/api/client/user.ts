import { BaseClient } from "./base";
import type { UserSettings } from "../types";

export class UserClient extends BaseClient {
  getSettings() {
    return this.get<UserSettings>("/api/user/settings");
  }

  updateSettings(data: Partial<UserSettings>) {
    return this.patch<UserSettings>("/api/user/settings", data);
  }

  changePassword(data: { currentPassword: string; newPassword: string }) {
    return this.patch("/api/user/password", data);
  }
}
