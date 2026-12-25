import SwiftUI

struct AIAssistantView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    @State private var inputText = ""

    private let quickPrompts = [
        "现在有哪些缺货？",
        "哪些快过期了？",
        "黑糖珍珠鲜奶怎么做？",
        "有哪些备料标准？",
        "我收藏了哪些配方？"
    ]

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing: 12) {
                        ForEach(store.messages) { msg in
                            messageBubble(msg)
                                .id(msg.id)
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
                }
                .onChange(of: store.messages.count) { _, _ in
                    if let last = store.messages.last {
                        withAnimation {
                            proxy.scrollTo(last.id, anchor: .bottom)
                        }
                    }
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 8) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(quickPrompts, id: \.self) { prompt in
                                Button {
                                    store.sendAIMessage(prompt)
                                } label: {
                                    Text(prompt)
                                        .font(.caption.weight(.medium))
                                        .foregroundStyle(.primary)
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 7)
                                        .background(
                                            scheme == .dark ? Color.white.opacity(0.10) : Color.white.opacity(0.56),
                                            in: Capsule()
                                        )
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal, 16)
                    }

                    HStack(spacing: 8) {
                        TextField("输入饮品名、原料或提问...", text: $inputText)
                            .font(.body)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                            .background(
                                scheme == .dark ? Color.white.opacity(0.10) : Color.white.opacity(0.62),
                                in: Capsule()
                            )
                            .onSubmit(send)

                        Button(action: send) {
                            Image(systemName: "arrow.up")
                                .font(.system(size: 16, weight: .bold))
                                .foregroundStyle(AppTheme.onBrand(for: scheme))
                                .frame(width: 40, height: 40)
                                .background(AppTheme.brand(for: scheme), in: Circle())
                        }
                        .buttonStyle(.plain)
                        .disabled(inputText.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 10)
                }
                .padding(.top, 8)
                .background(.ultraThinMaterial)
            }
            .navigationTitle("AI 门店助手")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("关闭") { dismiss() }
                }
                ToolbarItem(placement: .primaryAction) {
                    Button("清空") {
                        store.clearAIChat()
                    }
                }
            }
        }
    }

    private func send() {
        let q = inputText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return }
        store.sendAIMessage(q)
        inputText = ""
    }

    private func messageBubble(_ msg: ChatMessage) -> some View {
        HStack {
            if msg.isUser { Spacer(minLength: 48) }
            Text(msg.text)
                .font(.subheadline)
                .foregroundStyle(msg.isUser ? AppTheme.onBrand(for: scheme) : .primary)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(
                    msg.isUser
                        ? AnyShapeStyle(AppTheme.brand(for: scheme))
                        : AnyShapeStyle(scheme == .dark ? Color.white.opacity(0.10) : Color.white.opacity(0.56)),
                    in: RoundedRectangle(cornerRadius: 18, style: .continuous)
                )
            if !msg.isUser { Spacer(minLength: 48) }
        }
    }
}
