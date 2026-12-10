import handler from "../../api/search.js";
import { adapt } from "../../cf/adapter.js";

export const onRequest = adapt(handler);
