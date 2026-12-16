import SwiftUI
import UserNotifications

struct DailyView: View {
    @AppStorage("daily.nickname") private var nickname = ""
    @AppStorage("daily.focus") private var focus = 0
    @State private var editing = false
    @State private var draft = ""
    @State private var reminder = false
    @State private var time = Calendar.current.date(bySettingHour: 9, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var busy = false
    @State private var failed = false
    private let identifier = "daily.fortune"
    private var chinese: Bool { LanguageRuntime.currentAPILanguageCode.hasPrefix("zh") }
    private let colors: [Color] = [.orange, .mint, .cyan, .yellow, .pink, .teal, .purple]

    private var messages: [String] {
        chinese ? [
            "今天的突破口藏在一个好问题里，试着向同事请教。", "把最值得做的事放在上午，给它一段不被打扰的时间。", "分享一件刚完成的小成果，可能开启新的合作。", "整理一项旧计划，选出下一步最小的行动。", "今天适合把复杂的想法写成一句清晰的话。",
            "给很久没联系的朋友发一条真诚的问候。", "先听完，再回应。今天的默契来自耐心。", "说出一个具体的感谢，让对方知道你注意到了。", "与亲近的人约一次不看手机的散步。", "分享一段共同的回忆，让熟悉的关系有新温度。",
            "留意一件已经拥有却很少使用的东西。", "记下一笔真正带来快乐的消费。", "今天适合整理订阅，看看哪些仍然值得保留。", "写下一个储蓄愿望，想想它背后的意义。", "找一种不花钱也能享受的小乐趣。",
            "给一个好奇已久的话题留十分钟。", "今天适合放慢脚步，记录一个小进步。", "试试一条不同的路线，让新鲜感带来灵感。", "写下最近学到的一件事，分享给朋友。", "为自己留一段安静的时间，重新排好优先顺序。"
        ] : [
            "A good question could unlock your next step. Ask a colleague today.", "Give your most important task a quiet morning hour.", "Share a small win. It could start a new collaboration.", "Revisit an old plan and choose one small next step.", "Try putting a complicated idea into one clear sentence.",
            "Send a warm note to a friend you miss.", "Listen to the end before replying. Patience brings you closer.", "Thank someone for one specific thing you noticed.", "Take a phone-free walk with someone close.", "Share an old memory to bring warmth to a familiar friendship.",
            "Rediscover something useful you already own.", "Remember a purchase that brought lasting joy.", "Look through your subscriptions. Which ones still matter?", "Write down a savings goal and why it matters to you.", "Find one small pleasure that costs nothing.",
            "Give a long-held curiosity ten minutes today.", "Slow down and notice one small improvement.", "A different route could bring a fresh idea.", "Share something you recently learned with a friend.", "Take a quiet moment to reorder your priorities."
        ]
    }

    var body: some View {
        TimelineView(.everyMinute) { context in
            let fortune = DailyFortune(date: context.date, nickname: nickname, focus: focus)
            let names = chinese ? ["珊瑚橙", "薄荷绿", "天蓝", "金黄", "玫瑰粉", "青绿", "丁香紫"] : ["Coral", "Mint", "Sky blue", "Gold", "Rose", "Teal", "Lilac"]
            let categories = chinese ? ["事业", "人际关系", "财富", "个人成长"] : ["Career", "Relationships", "Wealth", "Personal growth"]
            GlassCard {
                VStack(alignment: .leading, spacing: 14) {
                    HStack {
                        Text(chinese ? "今日寄语" : "Daily fortune").font(.headline)
                        Spacer()
                        Button {
                            draft = nickname
                            editing = true
                        } label: {
                            Label(nickname.isEmpty ? (chinese ? "昵称" : "Nickname") : nickname, systemImage: "person.crop.circle").lineLimit(1)
                        }
                    }
                    Picker(chinese ? "关注领域" : "Focus", selection: $focus) {
                        ForEach(categories.indices, id: \.self) { index in Text(categories[index]).tag(index) }
                    }.pickerStyle(.menu).tint(.mint)
                    Text(messages[fortune.messageIndex]).font(.title3.weight(.medium)).fixedSize(horizontal: false, vertical: true)
                    HStack {
                        Circle().fill(colors[fortune.colorIndex]).frame(width: 16, height: 16)
                        Text((chinese ? "幸运色 · " : "Lucky color · ") + names[fortune.colorIndex])
                        Spacer()
                        Text((chinese ? "幸运数字 · " : "Lucky number · ") + String(fortune.number))
                    }.font(.subheadline)
                    Divider()
                    Toggle(chinese ? "每日提醒" : "Daily reminder", isOn: Binding(get: { reminder }, set: { enabled in
                        Task { await schedule(enabled, at: time) }
                    })).disabled(busy)
                    if reminder {
                        DatePicker(chinese ? "提醒时间" : "Time", selection: $time, displayedComponents: .hourAndMinute)
                            .disabled(busy)
                            .onChange(of: time) { newTime in Task { await schedule(true, at: newTime) } }
                    }
                    if failed {
                        Text(chinese ? "无法添加提醒，请检查通知权限。" : "Reminder unavailable. Check notification permissions in Settings.").font(.caption)
                    }
                }.foregroundStyle(.white)
            }
        }
        .alert(chinese ? "本机昵称" : "Nickname on this device", isPresented: $editing) {
            TextField(chinese ? "昵称" : "Nickname", text: $draft)
            Button(chinese ? "取消" : "Cancel", role: .cancel) {}
            Button(chinese ? "保存" : "Save") { nickname = String(draft.trimmingCharacters(in: .whitespacesAndNewlines).prefix(20)) }
        }
        .task {
            let requests = await UNUserNotificationCenter.current().pendingNotificationRequests()
            if let trigger = requests.first(where: { $0.identifier == identifier })?.trigger as? UNCalendarNotificationTrigger,
               let date = trigger.nextTriggerDate() {
                time = date
                reminder = true
            }
        }
    }

    @MainActor private func schedule(_ enabled: Bool, at date: Date) async {
        let center = UNUserNotificationCenter.current()
        failed = false
        guard enabled else {
            center.removePendingNotificationRequests(withIdentifiers: [identifier])
            reminder = false
            return
        }
        busy = true
        defer { busy = false }
        do {
            guard try await center.requestAuthorization(options: [.alert, .sound]) else {
                failed = true
                return
            }
            let content = UNMutableNotificationContent()
            content.body = chinese ? "今日寄语已准备好。" : "Your daily fortune is ready."
            content.sound = .default
            let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
            let trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: true)
            try await center.add(UNNotificationRequest(identifier: identifier, content: content, trigger: trigger))
            reminder = true
        } catch {
            failed = true
        }
    }
}

struct PhotoGuidance: View {
    var body: some View {
        Label(LanguageRuntime.currentAPILanguageCode.hasPrefix("zh")
              ? "每张照片只拍一只手。光线均匀，指尖和手腕完整入镜，掌纹清晰无反光。"
              : "One open palm per photo. Include fingertips and wrist, with sharp lines and even light, free of glare.", systemImage: "viewfinder")
            .font(.callout).foregroundStyle(.white.opacity(0.88))
    }
}