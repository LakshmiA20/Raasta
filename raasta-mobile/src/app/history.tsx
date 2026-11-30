import { Redirect, useRouter } from 'expo-router'
import { ActivityIndicator, ScrollView, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRaasta } from '../AppContext'
import { ActionButton, AppCard, PageHeader, ui } from '../ui'

export default function HistoryScreen() {
  const router = useRouter()
  const { authenticated, history, historyLoaded, error, clearError, openHistoryTask, logout } = useRaasta()

  if (!authenticated) return <Redirect href="/" />

  return (
    <SafeAreaView style={ui.safeArea}>
      <PageHeader onBack={() => router.replace('/home')} onLogout={() => { logout(); router.replace('/') }} />
      <ScrollView contentContainerStyle={ui.pageContent}>
        <Text style={ui.eyebrow}>SAVED ON THIS DEVICE</Text>
        <Text style={ui.pageTitle}>Task history</Text>
        <Text style={ui.bodyText}>This history uses local device storage only. It is not tied to an account and will not sync to another phone.</Text>
        {error ? <Text accessibilityRole="alert" style={ui.errorText}>{error}</Text> : null}
        {!historyLoaded ? <ActivityIndicator color="#1D5947" style={ui.loader} /> : null}
        {history.length === 0 && historyLoaded ? (
          <AppCard><Text style={ui.sectionTitle}>No saved tasks yet</Text><Text style={ui.bodyText}>Generated task plans you open will appear here on this device.</Text></AppCard>
        ) : null}
        {history.map((item) => {
          const completed = item.checkpoints.filter((checkpoint) => checkpoint.completed).length
          return (
            <AppCard key={item.id}>
              <Text style={ui.eyebrow}>{item.category.replaceAll('_', ' ').toUpperCase()} · LOCAL ONLY</Text>
              <Text style={ui.sectionTitle}>{item.title}</Text>
              <Text style={ui.bodyText}>{completed} of {item.checkpoints.length} checkpoints complete</Text>
              <Text style={ui.historyDate}>Updated {new Date(item.updatedAt).toLocaleString()}</Text>
              <ActionButton label="Continue task" secondary onPress={() => { clearError(); openHistoryTask(item); router.push('/task') }} />
            </AppCard>
          )
        })}
      </ScrollView>
    </SafeAreaView>
  )
}
