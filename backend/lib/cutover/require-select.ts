import { refuseWrite } from "./refuse-write";

/** Only single, application-generated SELECTs. Values are bound separately. No arbitrary SQL input. */
export function requireSelect(text: string): void {
  if (
    !/^\s*select\b/i.test(text) ||
    /;|--|\/\*|\b(into|insert|update|delete|replace|returning|drop|alter|create|truncate|merge|nextval|setval|set_config|load_extension|writefile)\b/i.test(
      text,
    )
  ) {
    refuseWrite();
  }
}
