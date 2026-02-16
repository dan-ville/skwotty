import { BaseClient } from "./base";
import type { AnalyticsData } from "../types";

export class AnalyticsClient extends BaseClient {
  getAll() {
    return this.get<AnalyticsData>("/api/analytics");
  }
}
