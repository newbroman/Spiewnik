import handler from "../../api/players.js";
import { adapt } from "../../cf/adapter.js";

export const onRequest = adapt(handler);
