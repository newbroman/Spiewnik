import handler from "../../api/spotify.js";
import { adapt } from "../../cf/adapter.js";

export const onRequest = adapt(handler);
