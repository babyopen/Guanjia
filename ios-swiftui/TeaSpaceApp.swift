import SwiftUI

@main
struct TeaSpaceApp: App {
    @StateObject private var store = ShopStore()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
                .preferredColorScheme(preferredScheme)
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .inactive || phase == .background {
                store.saveNow()
            }
        }
    }

    private var preferredScheme: ColorScheme? {
        switch store.state.settings.themeMode {
        case "light": return .light
        case "dark": return .dark
        default: return nil
        }
    }
}
