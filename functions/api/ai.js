import handler from "../../api/ai.js";
import { adapt } from "../../cf/adapter.js";

export const onRequest = adapt(handler);
