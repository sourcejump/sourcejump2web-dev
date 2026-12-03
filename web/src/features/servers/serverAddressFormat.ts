export function serverAddress({ ip, port }: { ip: string; port: number }) {
  return `${ip.includes(":") ? `[${ip}]` : ip}:${port}`;
}

export function connectHref(server: { ip: string; port: number }) {
  return `steam://connect/${serverAddress(server)}`;
}
