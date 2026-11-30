import { Redirect, useRouter } from 'expo-router'
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRaasta } from '../AppContext'
import type { GeneratedTask } from '../types'
import { ActionButton, AppCard, PageHeader, ui } from '../ui'
import { VoiceInputButton } from '../components/VoiceInputButton'

function taskProgress(task: GeneratedTask) {
  const completed = task.checkpoints.filter((checkpoint) => checkpoint.completed).length
  return { completed, total: task.checkpoints.length, percentage: task.checkpoints.length ? Math.round((completed / task.checkpoints.length) * 100) : 0 }
}

export default function TaskScreen() {
  const router = useRouter()
  const {
    authenticated,
    task,
    messages,
    chatText,
    setChatText,
    chatLoading,
    error,
    notice,
    clearError,
    logout,
    askQuestion,
    updateCheckpoint,
  } = useRaasta()

  if (!authenticated) return <Redirect href="/" />
  if (!task) return <Redirect href="/home" />

  const progress = task ? taskProgress(task) : { completed: 0, total: 0, percentage: 0 }

  return (
    <SafeAreaView style={ui.safeArea}>
      <PageHeader onBack={() => router.replace('/home')} onLogout={() => { logout(); router.replace('/') }} />
      <ScrollView contentContainerStyle={ui.pageContent} keyboardShouldPersistTaps="handled">
        <Text style={ui.eyebrow}>{task.category.replaceAll('_', ' ').toUpperCase()} · AI-GENERATED STARTING GUIDE</Text>
        <Text style={ui.pageTitle}>{task.title}</Text>
        <Text style={ui.bodyText}>{task.description}</Text>
        <AppCard>
          <Text style={ui.fieldLabel}>Your request</Text>
          <Text style={ui.bodyText}>“{task.originalRequest}”</Text>
        </AppCard>

        <AppCard>
          <View style={ui.progressLabels}>
            <Text style={ui.sectionTitle}>Checkpoint progress</Text>
            <Text style={ui.progressCount}>{progress.completed} of {progress.total}</Text>
          </View>
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: progress.total, now: progress.completed }} style={ui.progressTrack}>
            <View style={[ui.progressFill, { width: `${progress.percentage}%` }]} />
          </View>
          <Text style={ui.helperText}>{progress.percentage}% complete</Text>
        </AppCard>

        <Text style={ui.sectionHeading}>Checkpoints</Text>
        {task.checkpoints.map((checkpoint, index) => (
          <Pressable
            key={checkpoint.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: checkpoint.completed }}
            onPress={() => { void updateCheckpoint(checkpoint.id) }}
            style={[ui.checkpointCard, checkpoint.completed && ui.checkpointDone]}
          >
            <View style={[ui.checkbox, checkpoint.completed && ui.checkboxDone]}>
              <Text style={[ui.checkboxText, checkpoint.completed && { color: '#FFFFFF' }]}>{checkpoint.completed ? '✓' : String(index + 1)}</Text>
            </View>
            <View style={ui.checkpointCopy}>
              <Text style={ui.checkpointTitle}>{checkpoint.title}</Text>
              <Text style={ui.bodyText}>{checkpoint.description}</Text>
              <Text style={ui.checkpointStatus}>{checkpoint.completed ? 'Completed · tap to reopen' : 'Pending · tap when complete'}</Text>
            </View>
          </Pressable>
        ))}

        <Text style={ui.illustrativeNote}>These AI-generated checkpoints are illustrative, not verified official instructions. Confirm current requirements with the relevant institution or government source.</Text>

        <AppCard>
          <Text style={ui.sectionTitle}>Ask about this task</Text>
          <Text style={ui.helperText}>The assistant receives your current task and checkpoint progress. It cannot change your checklist.</Text>
          {messages.map((item, index) => (
            <View key={`${item.taskId}-${index}-${item.role}`} style={[ui.messageBubble, item.role === 'user' && ui.userBubble]}>
              <Text style={ui.messageRole}>{item.role === 'user' ? 'You' : 'Raasta'}</Text>
              <Text style={ui.bodyText}>{item.text}</Text>
            </View>
          ))}
          <View style={ui.voiceInputRow}>
            <TextInput
              accessibilityLabel="Ask a question about this task"
              style={[ui.textInput, ui.chatInput, ui.voiceField]}
              value={chatText}
              onChangeText={setChatText}
              placeholder="What should I do next?"
              placeholderTextColor="#83938A"
              multiline
              maxLength={1600}
              editable={!chatLoading}
            />
            <VoiceInputButton onTranscript={setChatText} disabled={chatLoading} />
          </View>
          {error ? <Text accessibilityRole="alert" style={ui.errorText}>{error}</Text> : null}
          <ActionButton label={chatLoading ? 'Raasta is thinking…' : 'Send question'} disabled={chatLoading || !chatText.trim()} onPress={() => { void askQuestion() }} />
          {chatLoading ? <ActivityIndicator color="#1D5947" style={ui.loader} /> : null}
        </AppCard>

        <ActionButton label="Finish task · Return Home" secondary onPress={() => { clearError(); router.replace('/home') }} />
        {notice ? <Text style={ui.noticeText}>{notice}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  )
}
