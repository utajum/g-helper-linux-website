// Starlight no longer ships types for this virtual module.
declare module "virtual:starlight/user-config" {
  const config: { description?: string; social?: { label: string; href: string; icon: string }[] };
  export default config;
}
