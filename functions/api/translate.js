import handler from "../../api/translate.js";
import { adapt } from "../../cf/adapter.js";

export const onRequest = adapt(handler);
