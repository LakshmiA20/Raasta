import { useRouter } from 'expo-router'
import { ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRaasta } from '../AppContext'
import { ActionButton, AppCard, colors, ui } from '../ui'

export default function LoginScreen() {
  const router = useRouter()
  const { openDemo } = useRaasta()

  function continueToHome() {
    openDemo()
    router.replace('/home')
  }

  return (
    <SafeAreaView style={ui.safeArea}>
      <ScrollView contentContainerStyle={ui.loginPage}>
        <View style={ui.loginBrand}>
          <View style={ui.brandMarkLarge}><Text style={ui.brandMarkTextLarge}>r</Text></View>
          <Text style={ui.brandNameLarge}>raasta</Text>
        </View>
        <View style={ui.loginCopy}>
          <Text style={ui.eyebrow}>A CALMER WAY FORWARD</Text>
          <Text style={ui.loginTitle}>Welcome to Raasta</Text>
          <Text style={ui.bodyText}>Clear, step-by-step guidance for everyday paperwork.</Text>
        </View>
        <AppCard>
          <Text style={ui.sectionTitle}>Mobile demo</Text>
          <Text style={ui.bodyText}>This prototype has no real account authentication. Your task history, if enabled, stays on this device.</Text>
          <ActionButton label="Continue in demo mode" onPress={continueToHome} />
        </AppCard>
        <Text style={[ui.footerText, { color: colors.muted }]}>Voice-first guidance for everyday paperwork</Text>
      </ScrollView>
    </SafeAreaView>
  )
}
