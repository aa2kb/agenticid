import { defineHandler, type InferProps } from "void";
import { homePage } from "@/server/console";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, (c) => homePage(signedInUser(c), c.get("orgId"), c.get("orgRole")));
