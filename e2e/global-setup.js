import { rm } from "node:fs/promises";

export default async function globalSetup() {
  await rm("/tmp/checkin-phase0-e2e.json", { force: true });
}
