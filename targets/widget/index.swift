import SwiftUI
import WidgetKit

// Every widget this extension ships. docs/features/FEAT-07-WIDGETS.md
@main
struct NinjaWidgets: WidgetBundle {
  var body: some Widget {
    TasksWidget()
  }
}
