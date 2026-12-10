import handler from "../../api/lyrics.js";
import { adapt } from "../../cf/adapter.js";

export const onRequest = adapt(handler);
