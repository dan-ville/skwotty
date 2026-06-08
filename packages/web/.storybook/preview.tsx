import type { Preview } from '@storybook/tanstack-react'
import type { ReactNode } from 'react'
import '../src/globals.css'

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
       color: /(background|color)$/i,
       date: /Date$/i,
      },
    },
    backgrounds: {
      options: {
        app: { name: 'App', value: '#0a0a0f' },
        card: { name: 'Card', value: '#141420' },
      },
    },
    a11y: {
      // 'todo' - show a11y violations in the test UI only
      // 'error' - fail CI on a11y violations
      // 'off' - skip a11y checks entirely
      test: 'todo'
    }
  },
  initialGlobals: {
    backgrounds: { value: 'app' },
  },
  decorators: [
    (Story: () => ReactNode) => (
      <div className="dark min-h-screen bg-background p-6 text-foreground">
        <Story />
      </div>
    ),
  ],
}

export default preview;
