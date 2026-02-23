export interface Command {
  id: string
  name: string
  icon?: string
  callback: () => void | Promise<void>
}

export interface ViewRegistration {
  id: string
  name: string
  icon?: string
  component: () => any // React component
}

export interface MetricRegistration {
  id: string
  label: string
  type: "number" | "string" | "duration"
  appliesTo?: string[] // exercise categories
}

export interface SettingsTabRegistration {
  id: string
  name: string
  component: () => any // React component
}
