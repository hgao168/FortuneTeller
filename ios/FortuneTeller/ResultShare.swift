import SwiftUI

struct ResultShare: View {
    let title: LocalizedStringKey
    let summary: String
    var score: Int? = nil
    @State private var preview: UIImage?
    @State private var failed = false
    @Environment(\.locale) private var locale
    private var chinese: Bool { LanguageRuntime.currentAPILanguageCode.hasPrefix("zh") }

    private var card: some View {
        VStack(alignment: .leading, spacing: 22) {
            Label("app.hero.title", systemImage: "sparkles").font(.headline).foregroundStyle(.mint)
            HStack {
                Text(title).font(.title.bold())
                Spacer()
                if let score { Text("\(score)%").font(.title.bold()).foregroundStyle(.orange) }
            }
            Text(summary).font(.title3).lineSpacing(5).lineLimit(10)
            Spacer()
            Text(chinese ? "AI 解读 · 仅供娱乐" : "AI reading · For entertainment only").font(.caption).foregroundStyle(.mint)
        }
        .foregroundStyle(.white)
        .padding(28)
        .frame(width: 360, height: 450, alignment: .topLeading)
        .background(LinearGradient(colors: [Color(red: 0.15, green: 0.09, blue: 0.22), Color(red: 0.09, green: 0.3, blue: 0.33)], startPoint: .topLeading, endPoint: .bottomTrailing))
        .environment(\.locale, locale)
        .environment(\.dynamicTypeSize, .large)
    }

    var body: some View {
        Button {
            let renderer = ImageRenderer(content: card)
            renderer.scale = 3
            preview = renderer.uiImage
            failed = preview == nil
        } label: {
            Label(chinese ? "分享卡片" : "Share card", systemImage: "square.and.arrow.up")
        }
        .alert(chinese ? "无法生成卡片" : "Could not create card", isPresented: $failed) {}
        .sheet(isPresented: Binding(get: { preview != nil }, set: { if !$0 { preview = nil } })) {
            if let preview {
                let image = Image(uiImage: preview)
                VStack(spacing: 20) {
                    image.resizable().scaledToFit()
                    ShareLink(item: image, preview: SharePreview(Text("app.hero.title"), image: image)) {
                        Label(chinese ? "分享卡片" : "Share card", systemImage: "square.and.arrow.up")
                    }.buttonStyle(.borderedProminent)
                    Button(chinese ? "取消" : "Cancel") { self.preview = nil }
                }.padding()
            }
        }
    }
}