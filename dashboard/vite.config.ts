import { defineConfig } from "vite";
import { vite } from "@canmingir/link/vite";

export default async () => defineConfig(await vite());
