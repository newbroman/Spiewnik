import handler from "../../api/supporter.js";
import { adapt } from "../../cf/adapter.js";

export const onRequest = adapt(handler);
