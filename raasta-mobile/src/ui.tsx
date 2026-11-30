import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

export const colors = {
  background: '#F6F4EC',
  surface: '#FFFFFF',
  ink: '#18352D',
  muted: '#63776D',
  green: '#1D5947',
  greenDark: '#174738',
  pale: '#E8F0E9',
  border: '#DCE5DD',
  error: '#9A382E',
  warning: '#805A19',
}

export function PageHeader({
  title = 'raasta',
  onBack,
  onLogout,
}: {
  title?: string
  onBack?: () => void
  onLogout?: () => void
}) {
  return (
    <View style={styles.topbar}>
      <View style={styles.brandLine}>
        {onBack ? <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back"><Text style={styles.backMark}>‹</Text></Pressable> : null}
        <View style={styles.brandMark}><Text style={styles.brandMarkText}>r</Text></View>
        <Text style={styles.brandName}>{title}</Text>
      </View>
      {onLogout ? <Pressable onPress={onLogout} style={styles.linkButton}><Text style={styles.linkText}>Log out</Text></Pressable> : null}
    </View>
  )
}

export function ActionButton({
  label,
  onPress,
  disabled = false,
  secondary = false,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  secondary?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>{label}</Text>
    </Pressable>
  )
}

export function AppCard({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>
}

export const ui = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  pageContent: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 26, paddingBottom: 46, gap: 16 },
  loginPage: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 36 },
  loginBrand: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 52 },
  brandMarkLarge: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  brandMarkTextLarge: { color: '#FFFFFF', fontSize: 35, fontWeight: '700', lineHeight: 42 },
  brandNameLarge: { color: colors.ink, fontSize: 34, fontWeight: '700', letterSpacing: -1 },
  loginCopy: { marginBottom: 24 },
  eyebrow: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1.1, marginBottom: 9 },
  loginTitle: { color: colors.ink, fontSize: 32, lineHeight: 39, fontWeight: '700', letterSpacing: -0.8, marginBottom: 10 },
  bodyText: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  footerText: { textAlign: 'center', color: colors.muted, fontSize: 12, marginTop: 32 },
  hero: { paddingVertical: 10 },
  heroTitle: { color: colors.ink, fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.8, marginBottom: 10 },
  heroDescription: { color: colors.muted, fontSize: 17, lineHeight: 25 },
  sectionTitle: { color: colors.ink, fontSize: 17, lineHeight: 23, fontWeight: '700' },
  sectionHeading: { color: colors.ink, fontSize: 21, fontWeight: '700', marginTop: 4 },
  fieldLabel: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  textInput: { minHeight: 48, paddingHorizontal: 13, paddingVertical: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 11, color: colors.ink, backgroundColor: '#FFFFFF', fontSize: 15 },
  goalInput: { minHeight: 116 },
  chatInput: { minHeight: 78 },
  voiceInputRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  voiceField: { flex: 1 },
  voiceControl: { width: 66, alignItems: 'center', gap: 5 },
  voiceButton: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.pale, alignItems: 'center', justifyContent: 'center' },
  voiceButtonActive: { backgroundColor: '#FCE9E6', borderColor: colors.error },
  voiceButtonDisabled: { opacity: 0.62 },
  voiceButtonPressed: { opacity: 0.78 },
  voiceIcon: { fontSize: 23, lineHeight: 30 },
  voiceStatus: { color: colors.muted, fontSize: 10, lineHeight: 13, textAlign: 'center' },
  voiceError: { color: colors.error },
  helperText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  loader: { marginVertical: 6 },
  errorText: { color: colors.error, fontSize: 13, lineHeight: 19 },
  noticeText: { color: colors.warning, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  homeActions: { flexDirection: 'row' },
  historyButton: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.pale, padding: 16 },
  historyButtonTitle: { color: colors.greenDark, fontSize: 15, fontWeight: '700' },
  historyButtonSub: { color: colors.muted, fontSize: 12, marginTop: 4 },
  illustrativeNote: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', paddingHorizontal: 5 },
  pageTitle: { color: colors.ink, fontSize: 30, lineHeight: 37, fontWeight: '700', letterSpacing: -0.6 },
  historyDate: { color: colors.muted, fontSize: 12 },
  progressLabels: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  progressCount: { color: colors.green, fontSize: 13, fontWeight: '700' },
  progressTrack: { height: 10, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.pale },
  progressFill: { height: '100%', borderRadius: 8, backgroundColor: colors.green },
  checkpointCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 13, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 15, backgroundColor: colors.surface },
  checkpointDone: { backgroundColor: '#EFF5F0', borderColor: '#B9CFBF' },
  checkbox: { width: 31, height: 31, borderWidth: 1, borderColor: colors.border, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  checkboxDone: { borderColor: colors.green, backgroundColor: colors.green },
  checkboxText: { color: colors.greenDark, fontSize: 13, fontWeight: '700' },
  checkpointCopy: { flex: 1, gap: 5 },
  checkpointTitle: { color: colors.ink, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  checkpointStatus: { color: colors.green, fontSize: 11, fontWeight: '700' },
  messageBubble: { padding: 12, borderRadius: 12, backgroundColor: colors.background, gap: 4 },
  userBubble: { backgroundColor: colors.pale },
  messageRole: { color: colors.green, fontSize: 12, fontWeight: '700' },
})

const styles = StyleSheet.create({
  topbar: { minHeight: 62, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.background },
  brandLine: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: { width: 32, height: 32, borderRadius: 11, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  brandMarkText: { color: '#FFFFFF', fontSize: 24, fontWeight: '700', lineHeight: 28 },
  brandName: { color: colors.ink, fontSize: 20, fontWeight: '700', letterSpacing: -0.5 },
  backMark: { color: colors.green, fontSize: 34, marginRight: 4, lineHeight: 36 },
  linkButton: { paddingVertical: 9, paddingHorizontal: 8 },
  linkText: { color: colors.green, fontSize: 14, fontWeight: '700' },
  card: { padding: 18, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 12 },
  button: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: colors.green },
  secondaryButton: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.pale },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  secondaryButtonText: { color: colors.greenDark },
  buttonDisabled: { opacity: 0.58 },
  buttonPressed: { opacity: 0.82 },
})
