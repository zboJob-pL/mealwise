export const DEPARTMENTS = [
  { id: "warzywa_owoce", label: "Warzywa i owoce", emoji: "🥕" },
  { id: "pieczywo", label: "Pieczywo", emoji: "🥖" },
  { id: "mieso_ryby", label: "Mięso i ryby", emoji: "🍗" },
  { id: "nabial", label: "Nabiał i jajka", emoji: "🥛" },
  { id: "suche", label: "Produkty suche", emoji: "🍚" },
  { id: "przyprawy", label: "Przyprawy", emoji: "🧂" },
  { id: "mrozonki", label: "Mrożonki", emoji: "🧊" },
  { id: "napoje", label: "Napoje", emoji: "🧃" },
  { id: "chemia", label: "Chemia", emoji: "🧴" },
  { id: "inne", label: "Inne", emoji: "🛒" },
] as const;

export type DepartmentId = (typeof DEPARTMENTS)[number]["id"];

export const DEPARTMENT_IDS = DEPARTMENTS.map((d) => d.id) as DepartmentId[];

export function departmentLabel(id: string) {
  return DEPARTMENTS.find((d) => d.id === id)?.label ?? "Inne";
}
