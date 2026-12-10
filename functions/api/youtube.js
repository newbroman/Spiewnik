import handler from "../../api/youtube.js";
import { adapt } from "../../cf/adapter.js";

export const onRequest = adapt(handler);
