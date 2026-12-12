import handler from "../../api/keys.js";
import { adapt } from "../../cf/adapter.js";

export const onRequest = adapt(handler);
