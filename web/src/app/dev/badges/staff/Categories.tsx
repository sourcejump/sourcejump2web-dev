"use client";
// Badge categories, on the badges page's Manage view: rename, reorder, add, and delete one with no badges.
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/ui/Button";
import { Card, Label } from "@/ui/Card";
import { DividedList } from "@/ui/Divided";
import { Input } from "@/ui/Input";
import { Tooltip } from "@/ui/Tooltip";
import { categories as initial, staffBadges } from "./mockStaff";

export function CategoriesCard() {
  const [categories, setCategories] = useState(initial);
  const [name, setName] = useState("");
  const move = (index: number, by: number) => {
    const next = [...categories];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(index + by, 0, moved);
    setCategories(next);
  };

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label>Categories</Label>
        <p className="text-text-muted text-sm">
          The groups on the badges page, in this order. A name saves when you
          leave its field.
        </p>
      </div>
      <DividedList as="ol">
        {categories.map((category, index) => {
          const count = staffBadges.filter(
            (b) => b.categoryId === category.id,
          ).length;
          return (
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
              />
              <span className="text-text-subtle w-20 text-right text-sm tabular-nums">
                {count} {count === 1 ? "badge" : "badges"}
              </span>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Move up"
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                <ArrowUp aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Move down"
                disabled={index === categories.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowDown aria-hidden />
              </Button>
              {count === 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Delete"
                  onClick={() =>
                    setCategories(
                      categories.filter((c) => c.id !== category.id),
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
                    aria-label="Delete"
                    aria-disabled
                    className="opacity-50"
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </Tooltip>
              )}
            </li>
          );
        })}
      </DividedList>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          setCategories([...categories, { id: Date.now(), name: name.trim() }]);
          setName("");
        }}
      >
        <Input
          aria-label="New category"
          placeholder="New category"
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="grow"
        />
        <Button type="submit" disabled={!name.trim()}>
          <Plus aria-hidden />
          Add
        </Button>
      </form>
    </Card>
  );
}
