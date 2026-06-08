import type { Meta, StoryObj } from "@storybook/tanstack-react"
import { BuilderHeaderActions } from "./builder-header-actions"
import { WorkoutHeader } from "../workout-header"

/**
 * Save / Discard cluster as it sits in the builder header (top-right), for
 * issue #61. Rendered inside a stand-in header so the placement reads true.
 */
const meta = {
  title: "Workout/BuilderHeaderActions",
  component: BuilderHeaderActions,
  parameters: { layout: "fullscreen" },
  args: {
    formId: "demo-form",
    primaryLabel: "Save Workout",
    primaryShortLabel: "Save",
    primaryPendingLabel: "Saving...",
    onDiscard: () => alert("discard"),
  },
  decorators: [
    // Render inside the real WorkoutHeader so the prototype faithfully shows
    // title truncation + responsive action sizing (important at phone widths).
    (Story) => (
      <div className="mx-auto max-w-3xl">
        <WorkoutHeader title="Edit Planned Workout" onBack={() => {}} rightAction={<Story />} />
        <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
          + Add Exercise
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof BuilderHeaderActions>

export default meta
type Story = StoryObj<typeof meta>

/** Planned/log workout — Save primary + Discard ghost. */
export const WithDiscard: Story = {}

/** Template / fresh workout — primary only, no draft to discard. */
export const PrimaryOnly: Story = { args: { onDiscard: undefined } }

/** Mid-save. */
export const Saving: Story = { args: { isPending: true } }
