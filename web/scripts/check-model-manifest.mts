import { readRemoteModelConfig } from "../lib/modelConfig.ts";

const source = process.env.KALKI_MODEL_CONFIG_URL;
if (!source?.trim()) {
  console.error("Set KALKI_MODEL_CONFIG_URL to the staging manifest endpoint.");
  process.exitCode = 1;
} else {
  try {
    const config = await readRemoteModelConfig(source);
    console.log(JSON.stringify({ version: 1, ...config }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "The model manifest could not be checked.");
    process.exitCode = 1;
  }
}
