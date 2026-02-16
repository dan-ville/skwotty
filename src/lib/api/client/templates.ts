import { BaseClient } from "./base";
import type { Template, CreateTemplateInput } from "../types";

export class TemplateClient extends BaseClient {
  list() {
    return this.get<Template[]>("/api/templates");
  }

  getById(id: string) {
    return this.get<Template>(`/api/templates/${id}`);
  }

  create(input: CreateTemplateInput) {
    return this.post<Template>("/api/templates", input);
  }

  remove(id: string) {
    return this.delete(`/api/templates/${id}`);
  }
}
