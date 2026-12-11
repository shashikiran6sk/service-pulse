import "server-only";
import source from "../data/service-usage.json";
import { validateDataset } from "./validation";

/** A static import lets Next.js include the local source in server deployment bundles. */
export function loadDataset() {
  return validateDataset(source);
}
