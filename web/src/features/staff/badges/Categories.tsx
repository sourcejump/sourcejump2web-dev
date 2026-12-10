"use client";
// Badge categories: the groups on the badges page, in order. A name saves when its field is left; arrows move
// one up or down; an empty category can be deleted; a new one goes last.
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { api, type Schemas } from "@/api/client";
import { Button } from "@/ui/Button";
import { Card, Label } from "@/ui/Card";
import { DividedList } from "@/ui/Divided";
import { Input } from "@/ui/Input";
import { Tooltip } from "@/ui/Tooltip";
import { useStaffAction } from "../useStaffAction";

type Category = Schemas["BadgeCategory"];

export function Categories({ categories }: { categories: Category[] }) {
  const [name, setName] = useState("");
  const action = useStaffAction();

  const move = (index: number, by: number) => {
    const order = categories.map((category) => category.id);
    const [moved] = order.splice(index, 1);
    if (moved === undefined) return;
    order.splice(index + by, 0, moved);
    void action.run(
      () =>
        api.PUT("/v1/staff/badge-categories/order", {
          body: { categories: order },
        }),
      "The order couldn't be saved. Reload and try again.",
    );
  };

  async function add(event: FormEvent) {
    event.preventDefault();
    const done = await action.run(
      () =>
        api.POST("/v1/staff/badge-categories", {
          body: { name: name.trim() },
        }),
      "The category couldn't be added. Try again.",
    );
    if (done) setName("");
  }

  return (
    <Card className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label>Categories</Label>
        <p className="text-text-muted text-sm">
          The groups on the badges page, in this order. A name saves when you
          leave its field.
        </p>
      </div>
      {categories.length > 0 && (
        <DividedList as="ol">
          {categories.map((category, index) => (
            // Re-keyed on its place, so a moved row rises in where it lands.
            <li
              key={`${category.id}-${index}`}
              className="motion-rank-change flex items-center gap-2 py-2"
            >
              <Input
                aria-label="Category name"
                defaultValue={category.name}
                maxLength={40}
                size="sm"
                className="grow"
                onBlur={(event) => {
                  const next = event.target.value.trim();
                  if (!next || next === category.name) return;
                  void action.run(
                    () =>
                      api.PUT("/v1/staff/badge-categories/{id}", {
                        params: { path: { id: category.id } },
                        body: { name: next },
                      }),
                    "The name couldn't be saved. Try again.",
                  );
                }}
              />
              <span className="text-text-subtle w-20 text-right text-sm tabular-nums">
                {category.badges} {category.badges === 1 ? "badge" : "badges"}
              </span>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Move ${category.name} up`}
                disabled={index === 0 || action.busy}
                onClick={() => move(index, -1)}
              >
                <ArrowUp aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Move ${category.name} down`}
                disabled={index === categories.length - 1 || action.busy}
                onClick={() => move(index, 1)}
              >
                <ArrowDown aria-hidden />
              </Button>
              {category.badges === 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete ${category.name}`}
                  disabled={action.busy}
                  onClick={() =>
                    action.run(
                      () =>
                        api.DELETE("/v1/staff/badge-categories/{id}", {
                          params: { path: { id: category.id } },
                        }),
                      "The category couldn't be deleted. Try again.",
                    )
                  }
                >
                  <Trash2 aria-hidden />
                </Button>
              ) : (
                <Tooltip content="Move its badges to another category first.">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${category.name}`}
                    aria-disabled
                    className="opacity-50"
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </Tooltip>
              )}
            </li>
          ))}
        </DividedList>
      )}
      <form className="flex gap-2" onSubmit={add}>
        <Input
          aria-label="New category"
          placeholder="New category"
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="grow"
        />
        <Button type="submit" disabled={!name.trim() || action.busy}>
          <Plus aria-hidden />
          Add
        </Button>
      </form>
      {action.error && <p className="text-danger text-sm">{action.error}</p>}
    </Card>
  );
}
