import type { Meta, StoryObj } from "@storybook/tanstack-react"
import { SetRow } from "./set-row"
import { getSetRowCapabilities } from "./capabilities"
import type { SetValue, SetCallbacks } from "./set-controller-types"

/**
 * SetRow layout regression coverage for issue #61: the trailing action icons
 * (and the skip button, when shown) must stay on a single line — the trash
 * icon used to wrap because the grid template didn't reserve a skip column.
 */
const value: SetValue = {
  uid: "set-1",
  setNumber: 1,
  setType: "working",
  weight: 225,
  reps: 4,
  rpe: 8,
  prescribedPct1rm: null,
  completed: false,
  skipped: false,
}

const noop = () => {}
const callbacks: SetCallbacks = {
  onDraftChange: noop,
  onCommit: noop,
  onTogglePercent: noop,
  onToggleComplete: noop,
  onDuplicate: noop,
  onRemove: noop,
  onSkip: noop,
}

const meta = {
  title: "Workout/SetRow",
  component: SetRow,
  parameters: { layout: "padded" },
  args: { value, callbacks, weightUnit: "lbs" },
} satisfies Meta<typeof SetRow>

export default meta
type Story = StoryObj<typeof meta>

/** Ad-hoc live workout (no prescription) — no skip button. */
export const LiveAdHoc: Story = {
  args: { capabilities: getSetRowCapabilities("live", { isBodyweight: false }) },
}

/** Prescribed live workout — skip button appears, everything stays on one line. */
export const LivePrescribed: Story = {
  args: {
    capabilities: getSetRowCapabilities("live", { isBodyweight: false, hasPrescriptionSource: true }),
  },
}

/** Prescribed live workout on mobile — narrow grid, still single line. */
export const LivePrescribedMobile: Story = {
  decorators: [(Story) => <div className="max-w-[420px]"><Story /></div>],
  args: {
    capabilities: getSetRowCapabilities("live", {
      isBodyweight: false,
      mobile: true,
      hasPrescriptionSource: true,
    }),
  },
}

/** Batch authoring (template) — %-toggle column, no skip/check. */
export const BatchTemplate: Story = {
  args: { capabilities: getSetRowCapabilities("template", { isBodyweight: false }) },
}
