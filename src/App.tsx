import { Toaster } from 'sonner'
import { useTheme } from 'next-themes'
import { ThemeProvider } from '@/components/theme-provider'
import { PanelPage } from '@/modules/panel'

export default function App() {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="mah-form-theme"
      disableTransitionOnChange
    >
      <PanelPage />
      <ThemedToaster />
    </ThemeProvider>
  )
}

function ThemedToaster() {
  const { resolvedTheme } = useTheme()
  return (
    <Toaster
      position="bottom-center"
      richColors
      closeButton
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
    />
  )
}
