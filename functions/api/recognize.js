import handler from "../../api/recognize.js";
import { adapt } from "../../cf/adapter.js";

export const onRequest = adapt(handler);
