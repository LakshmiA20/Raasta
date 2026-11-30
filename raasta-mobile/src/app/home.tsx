import { Redirect, useRouter } from 'expo-router'
import { useRaasta } from '../AppContext'
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ActionButton, AppCard, PageHeader, ui } from '../ui'
import { VoiceInputButton } from '../components/VoiceInputButton'

export default function HomeScreen() {
  const router = useRouter()
  const {
    authenticated,
    apiBaseUrl,
    setApiBaseUrl,
    goal,
    setGoal,
    history,
    loading,
    error,
    clearError,
    logout,
    startTask,
  } = useRaasta()

  if (!authenticated) return <Redirect href="/" />

  async function submitGoal() {
    if (await startTask()) router.push('/task')
  }

  return (
    <SafeAreaView style={ui.safeArea}>
      <PageHeader onLogout={() => { logout(); router.replace('/') }} />
      <ScrollView contentContainerStyle={ui.pageContent} keyboardShouldPersistTaps="handled">
        <View style={ui.hero}>
          <Text style={ui.eyebrow}>A CALMER WAY FORWARD</Text>
          <Text style={ui.heroTitle}>What do you want to get done today?</Text>
          <Text style={ui.heroDescription}>Tell me in your own words. We&apos;ll figure it out together.</Text>
        </View>

        <AppCard>
          <Text style={ui.fieldLabel}>Your goal</Text>
          <View style={ui.voiceInputRow}>
            <TextInput
              accessibilityLabel="Describe the task you want help with"
              style={[ui.textInput, ui.goalInput, ui.voiceField]}
              value={goal}
              onChangeText={setGoal}
              placeholder="For example: I need to update my address at the bank"
              placeholderTextColor="#83938A"
              multiline
              maxLength={1600}
              textAlignVertical="top"
              editable={!loading}
            />
            <VoiceInputButton onTranscript={setGoal} disabled={loading} />
          </View>
          <Text style={ui.helperText}>Please don’t include passwords, PINs, OTPs, or identity numbers.</Text>
          {error ? <Text accessibilityRole="alert" style={ui.errorText}>{error}</Text> : null}
          <ActionButton label={loading ? 'Preparing your guide…' : 'Create my task guide'} disabled={loading} onPress={() => { void submitGoal() }} />
          {loading ? <ActivityIndicator color="#1D5947" style={ui.loader} /> : null}
        </AppCard>

        <Pressable style={ui.historyButton} onPress={() => { clearError(); router.push('/history') }}>
          <Text style={ui.historyButtonTitle}>Task history</Text>
          <Text style={ui.historyButtonSub}>{history.length} saved on this device</Text>
        </Pressable>

        <AppCard>
          <Text style={ui.sectionTitle}>Connect to the backend</Text>
          <Text style={ui.bodyText}>Use your laptop’s LAN IPv4 address and port 3000. Don’t use localhost on a phone.</Text>
          <TextInput
            accessibilityLabel="Backend base URL"
            style={ui.textInput}
            value={apiBaseUrl}
            onChangeText={(value) => { setApiBaseUrl(value); clearError() }}
            placeholder="http://<laptop-LAN-IP>:3000"
            placeholderTextColor="#83938A"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          <Text style={ui.helperText}>You can also set EXPO_PUBLIC_API_BASE_URL before starting Expo.</Text>
        </AppCard>

        <Text style={ui.illustrativeNote}>AI-generated plans are illustrative starting points, not verified official instructions.</Text>
      </ScrollView>
    </SafeAreaView>
  )
}
