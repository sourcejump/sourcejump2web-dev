export function displayStyleOrder(keys: string[]) {
  const normal = keys.indexOf("normal");
  const autosync = keys.indexOf("autosync");
  if (normal < 0 || autosync < 0 || autosync === normal + 1) return keys;

  const order = keys.filter((key) => key !== "autosync");
  order.splice(order.indexOf("normal") + 1, 0, "autosync");
  return order;
}
