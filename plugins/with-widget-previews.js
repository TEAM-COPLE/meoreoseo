const fs = require('fs');
const path = require('path');
const { withFinalizedMod } = require('expo/config-plugins');

function toAndroidResourceName(name) {
  const resourceName = name
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  return /^[a-z]/.test(resourceName) ? resourceName : `widget_${resourceName}`;
}

const LIGHT_COLORS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <!-- Monochrome Studio Light widget preview palette -->
  <color name="widget_bg">#FFFFFF</color>
  <color name="widget_surface">#F4F4F5</color>
  <color name="widget_border">#E4E4E7</color>
  <color name="widget_text">#09090B</color>
  <color name="widget_text_secondary">#52525B</color>
  <color name="widget_tint">#18181B</color>
  <color name="widget_tint_soft">#E4E4E7</color>
  <color name="widget_on_tint">#FFFFFF</color>
  <color name="widget_warm">#D97706</color>
  <color name="widget_success">#0E9F6E</color>
  <color name="widget_danger">#DC263F</color>
  <color name="widget_course_blue">#4C6EF5</color>
  <color name="widget_course_mint">#0CA678</color>
</resources>
`;

const DARK_COLORS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <!-- Monochrome Studio Dark widget preview palette -->
  <color name="widget_bg">#0A0A0B</color>
  <color name="widget_surface">#18181D</color>
  <color name="widget_border">#27272A</color>
  <color name="widget_text">#F4F4F5</color>
  <color name="widget_text_secondary">#A1A1AA</color>
  <color name="widget_tint">#F4F4F5</color>
  <color name="widget_tint_soft">#27272E</color>
  <color name="widget_on_tint">#09090B</color>
  <color name="widget_warm">#FCD34D</color>
  <color name="widget_success">#4ADE80</color>
  <color name="widget_danger">#FF7B89</color>
  <color name="widget_course_blue">#4C6EF5</color>
  <color name="widget_course_mint">#0CA678</color>
</resources>
`;

const DRAWABLES = {
  'widget_preview_bg.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_bg" />
  <stroke android:width="1dp" android:color="@color/widget_border" />
  <corners android:radius="20dp" />
</shape>
`,
  'widget_preview_surface.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_surface" />
  <corners android:radius="10dp" />
</shape>
`,
  'widget_preview_tint_pill.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_tint_soft" />
  <corners android:radius="99dp" />
</shape>
`,
  'widget_preview_action_btn.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_tint_soft" />
  <corners android:radius="8dp" />
</shape>
`,
  'widget_preview_check_empty.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_bg" />
  <corners android:radius="6dp" />
</shape>
`,
  'widget_preview_check_done.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_tint" />
  <corners android:radius="6dp" />
</shape>
`,
  'widget_preview_circle_done.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
  <solid android:color="@color/widget_success" />
</shape>
`,
  'widget_preview_circle_empty.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
  <solid android:color="@color/widget_bg" />
</shape>
`,
  'widget_preview_bar_tint.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_tint" />
  <corners android:radius="99dp" />
</shape>
`,
  'widget_preview_course_blue.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_course_blue" />
  <corners android:radius="99dp" />
</shape>
`,
  'widget_preview_course_mint.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_course_mint" />
  <corners android:radius="99dp" />
</shape>
`,
  'widget_preview_dot_tint.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
  <solid android:color="@color/widget_tint" />
</shape>
`,
  'widget_preview_dot_warm.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
  <solid android:color="@color/widget_warm" />
</shape>
`,
  'widget_preview_dot_success.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
  <solid android:color="@color/widget_success" />
</shape>
`,
};

const PREVIEW_LAYOUTS = {
  DashboardMediumWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="12dp">
  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:layout_weight="1" android:text="멀어서 · 오늘" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="루틴 2/4 · 2시간 15분" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
  </LinearLayout>
  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="6dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="할 일 (2)" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="장보기 (우유, 계란)" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>
  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="6dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="일정 (2)" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="10:00 팀 주간 미팅" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>
</LinearLayout>
`,
  DashboardWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:layout_weight="1" android:text="멀어서 · 오늘" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="할 일 2 · 일정 2" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:orientation="horizontal">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 할 일" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="5dp" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 일정" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="5dp" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="▶ 공부" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="5dp" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 메모" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:background="@drawable/widget_preview_surface" android:orientation="vertical" android:padding="10dp">
    <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="horizontal">
      <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:text="할 일" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="2개 남음" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
    </LinearLayout>
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="4dp" android:text="☐ 장보기 (우유, 계란)" android:textColor="@color/widget_text" android:textSize="12sp" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="2dp" android:text="☐ 회의 자료 정리" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="일정 (2)" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="10:00 팀 주간 미팅" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="습관 (2/3)" android:textColor="@color/widget_success" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="✓ 아침 스트레칭" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="7dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="공부" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="2시간 15분" android:textColor="@color/widget_text" android:textSize="12sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="목표 75%" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
  </LinearLayout>
</LinearLayout>
`,
  TimetableWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="12dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="오늘 시간표" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="화요일 · 3개" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="전체 보기" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="7dp">
    <ImageView android:layout_width="4dp" android:layout_height="28dp" android:background="@drawable/widget_preview_course_blue" />
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:orientation="vertical">
      <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
        <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:maxLines="1" android:text="인터랙션 디자인" android:textColor="@color/widget_text" android:textSize="12sp" android:textStyle="bold" />
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="조형관 302" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
      </LinearLayout>
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="2dp" android:text="09:00 – 10:30" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    </LinearLayout>
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="5dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="7dp">
    <ImageView android:layout_width="4dp" android:layout_height="28dp" android:background="@drawable/widget_preview_course_mint" />
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:orientation="vertical">
      <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
        <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:maxLines="1" android:text="알고리즘" android:textColor="@color/widget_text" android:textSize="12sp" android:textStyle="bold" />
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="공학관 410" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
      </LinearLayout>
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="2dp" android:text="13:00 – 14:30" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    </LinearLayout>
  </LinearLayout>
</LinearLayout>
`,
  WeeklyTimetableWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="12dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="주간 시간표" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2026년 2학기 · 6개" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="전체 보기" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="6dp" android:paddingVertical="2dp" android:text="월요일" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="4dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="9dp" android:paddingVertical="6dp">
    <ImageView android:layout_width="4dp" android:layout_height="26dp" android:background="@drawable/widget_preview_course_blue" />
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:orientation="vertical">
      <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
        <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:maxLines="1" android:text="인터랙션 디자인" android:textColor="@color/widget_text" android:textSize="12sp" android:textStyle="bold" />
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="조형관 302" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
      </LinearLayout>
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="2dp" android:text="09:00 – 10:30" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    </LinearLayout>
  </LinearLayout>

  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="7dp" android:background="@drawable/widget_preview_check_done" android:paddingHorizontal="6dp" android:paddingVertical="2dp" android:text="화요일 · 오늘" android:textColor="@color/widget_on_tint" android:textSize="10sp" android:textStyle="bold" />
  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="4dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="9dp" android:paddingVertical="6dp">
    <ImageView android:layout_width="4dp" android:layout_height="26dp" android:background="@drawable/widget_preview_course_mint" />
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:orientation="vertical">
      <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
        <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:maxLines="1" android:text="알고리즘" android:textColor="@color/widget_text" android:textSize="12sp" android:textStyle="bold" />
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="공학관 410" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
      </LinearLayout>
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="2dp" android:text="13:00 – 14:30" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    </LinearLayout>
  </LinearLayout>

  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="7dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="6dp" android:paddingVertical="2dp" android:text="수요일" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="4dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="9dp" android:paddingVertical="6dp">
    <ImageView android:layout_width="4dp" android:layout_height="26dp" android:background="@drawable/widget_preview_course_blue" />
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:orientation="vertical">
      <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
        <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:maxLines="1" android:text="데이터 시각화" android:textColor="@color/widget_text" android:textSize="12sp" android:textStyle="bold" />
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="창의관 205" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
      </LinearLayout>
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="2dp" android:text="15:00 – 16:30" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    </LinearLayout>
  </LinearLayout>
</LinearLayout>
`,
  RoutinesWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="12dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_warm" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="하루 루틴" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2/4" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="7dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_check_done" android:gravity="center" android:text="✓" android:textColor="@color/widget_on_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:text="07:00" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:layout_weight="1" android:maxLines="1" android:text="기상 · 물 한 잔" android:textColor="@color/widget_text_secondary" android:textSize="12sp" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="5dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="7dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_check_empty" android:gravity="center" android:text="" android:textSize="11sp" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:text="09:00" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:layout_weight="1" android:maxLines="1" android:text="오전 집중 공부" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>
</LinearLayout>
`,
  TodoWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:gravity="center_vertical"
    android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="할 일" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="3개 남음" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="10dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_check_empty" android:gravity="center" android:text="" android:textSize="11sp" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="장보기 (우유, 계란)" android:textColor="@color/widget_text" android:textSize="13sp" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="6dp" android:paddingVertical="2dp" android:text="오늘" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_check_done" android:gravity="center" android:text="✓" android:textColor="@color/widget_on_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="운동 30분" android:textColor="@color/widget_text_secondary" android:textSize="13sp" />
  </LinearLayout>
</LinearLayout>
`,
  EventsWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_warm" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="일정" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2건" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="10dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:orientation="vertical">
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="팀 주간 미팅" android:textColor="@color/widget_text" android:textSize="13sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="10:00 – 11:00" android:textColor="@color/widget_text_secondary" android:textSize="11sp" />
    </LinearLayout>
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:orientation="vertical">
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="치과 예약" android:textColor="@color/widget_text" android:textSize="13sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="15:30" android:textColor="@color/widget_text_secondary" android:textSize="11sp" />
    </LinearLayout>
  </LinearLayout>
</LinearLayout>
`,
  StudyWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="공부 타이머" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:layout_weight="1" android:text="🔥 6일" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="▶ 시작" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:background="@drawable/widget_preview_surface" android:orientation="vertical" android:paddingHorizontal="12dp" android:paddingVertical="10dp">
    <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
      <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:text="2시간 15분" android:textColor="@color/widget_text" android:textSize="18sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="목표 3시간 · 75%" android:textColor="@color/widget_text_secondary" android:textSize="11sp" android:textStyle="bold" />
    </LinearLayout>
    <ImageView android:layout_width="160dp" android:layout_height="6dp" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_bar_tint" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:orientation="horizontal">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="9dp" android:paddingVertical="5dp" android:text="✈️ 비행기" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="9dp" android:paddingVertical="5dp" android:text="🚀 우주선" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>
</LinearLayout>
`,
  HabitsWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_success" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="습관" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2/3" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="10dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_circle_done" android:gravity="center" android:text="✓" android:textColor="@color/widget_on_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="아침 스트레칭" android:textColor="@color/widget_text_secondary" android:textSize="13sp" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="🔥 7일" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_circle_empty" android:gravity="center" android:text="" android:textSize="11sp" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="영단어 10개" android:textColor="@color/widget_text" android:textSize="13sp" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="🔥 4일" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>
</LinearLayout>
`,
  NotesWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="메모" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2개" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 새 메모" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="10dp" android:background="@drawable/widget_preview_surface" android:orientation="vertical" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="horizontal">
      <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:maxLines="1" android:text="📌 이번 주 목표" android:textColor="@color/widget_text" android:textSize="13sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="오늘" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
    </LinearLayout>
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:maxLines="1" android:text="매일 물 2L 마시기, 책 20페이지 읽기" android:textColor="@color/widget_text_secondary" android:textSize="11sp" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:orientation="vertical" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="horizontal">
      <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:maxLines="1" android:text="아이디어 메모" android:textColor="@color/widget_text" android:textSize="13sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="어제" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
    </LinearLayout>
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:maxLines="1" android:text="주말 나들이 준비물 체크리스트" android:textColor="@color/widget_text_secondary" android:textSize="11sp" />
  </LinearLayout>
</LinearLayout>
`,
  WorkoutsWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="12dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_success" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="운동" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="50분 · 360 kcal" android:textColor="@color/widget_success" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_action_btn" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 기록" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="7dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="6dp" android:paddingVertical="2dp" android:text="근력" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:orientation="vertical">
      <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
        <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:maxLines="1" android:text="벤치프레스" android:textColor="@color/widget_text" android:textSize="12sp" android:textStyle="bold" />
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="140 kcal" android:textColor="@color/widget_success" android:textSize="11sp" android:textStyle="bold" />
      </LinearLayout>
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:maxLines="1" android:text="4세트 · 총 2,400kg · 보통" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
    </LinearLayout>
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="5dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="7dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="6dp" android:paddingVertical="2dp" android:text="유산소" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:orientation="vertical">
      <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
        <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:maxLines="1" android:text="러닝" android:textColor="@color/widget_text" android:textSize="12sp" android:textStyle="bold" />
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="220 kcal" android:textColor="@color/widget_success" android:textSize="11sp" android:textStyle="bold" />
      </LinearLayout>
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:maxLines="1" android:text="30분 · 5km · 보통" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
    </LinearLayout>
  </LinearLayout>
</LinearLayout>
`,
};

function createBaseWidgetProviderKt(androidPackage, scheme) {
  return `package ${androidPackage}

import android.content.Context
import android.content.Intent
import android.net.Uri
import expo.modules.widgets.ExpoWidgetsAppWidgetProvider

/**
 * Android 홈 화면 위젯에서 "open:..." 버튼을 눌렀을 때 앱을 포그라운드로 실행하고
 * 해당 Expo Router 딥링크(${scheme}://...)로 즉시 이동한다.
 * (expo-widgets 기본 브로드캐스트만으로는 백그라운드/종료 상태에서 앱이 열리지 않는다.)
 */
open class MeoreoseoWidgetProvider(
  widgetName: String
) : ExpoWidgetsAppWidgetProvider(widgetName) {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == WIDGET_INTERACTION_ACTION) {
      val target = intent.getStringExtra(WIDGET_INTERACTION_TARGET_EXTRA)
      if (target != null && target.startsWith("open:")) {
        if (openAppRoute(context, target.removePrefix("open:"))) {
          return
        }
      }
    }
    super.onReceive(context, intent)
  }

  private fun isAllowedRoute(rawRoute: String): Boolean {
    if (!rawRoute.startsWith("/")) return false
    if (rawRoute == "/") return true
    val parts = rawRoute.split("?", limit = 2)
    val path = parts[0]
    val query = if (parts.size == 2) parts[1] else null
    if (query != null && !QUERY_REGEX.matches(query)) return false
    return path in ALLOWED_EXACT_PATHS || NOTE_PATH_REGEX.matches(path)
  }

  private fun openAppRoute(context: Context, rawRoute: String): Boolean {
    if (!isAllowedRoute(rawRoute)) return false

    val nonce = System.currentTimeMillis()
    val normalizedRoute = when {
      rawRoute.startsWith("/note/preview-") -> "/notes"
      rawRoute == "/note/new" -> "/note/new?t=$nonce"
      rawRoute.contains("add=1") -> rawRoute.replace("add=1", "add=$nonce")
      rawRoute.contains("launch=") -> "$rawRoute&t=$nonce"
      else -> rawRoute
    }

    val pathWithoutLeadingSlash = normalizedRoute.removePrefix("/")
    val uriString = if (pathWithoutLeadingSlash.isEmpty()) {
      "${scheme}://"
    } else {
      "${scheme}://$pathWithoutLeadingSlash"
    }

    val launchIntent = Intent(Intent.ACTION_VIEW, Uri.parse(uriString)).apply {
      setPackage(context.packageName)
      addFlags(
        Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_CLEAR_TOP or
          Intent.FLAG_ACTIVITY_SINGLE_TOP
      )
    }

    return try {
      context.startActivity(launchIntent)
      true
    } catch (_: Exception) {
      val fallback = context.packageManager.getLaunchIntentForPackage(context.packageName)
      if (fallback != null) {
        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { context.startActivity(fallback) }.isSuccess
      } else {
        false
      }
    }
  }

  companion object {
    private const val WIDGET_INTERACTION_ACTION = "expo.modules.widgets.ACTION_WIDGET_INTERACTION"
    private const val WIDGET_INTERACTION_TARGET_EXTRA = "expo.modules.widgets.extra.TARGET"
    private val ALLOWED_EXACT_PATHS = setOf(
      "/todos",
      "/calendar",
      "/notes",
      "/habits",
      "/study",
      "/routines",
      "/workouts",
      "/settings",
      "/widget-settings"
    )
    private val NOTE_PATH_REGEX = Regex("^/note/[A-Za-z0-9_-]+$")
    private val QUERY_REGEX = Regex("^[A-Za-z0-9=&_-]+$")
  }
}
`;
}

module.exports = function withWidgetPreviews(config) {
  return withFinalizedMod(config, [
    'android',
    async (modConfig) => {
      const platformRoot = modConfig.modRequest.platformProjectRoot;
      const resRoot = path.join(platformRoot, 'app/src/main/res');
      const valuesDir = path.join(resRoot, 'values');
      const valuesNightDir = path.join(resRoot, 'values-night');
      const drawableDir = path.join(resRoot, 'drawable');
      const layoutDir = path.join(resRoot, 'layout');
      const xmlDir = path.join(resRoot, 'xml');

      fs.mkdirSync(valuesDir, { recursive: true });
      fs.mkdirSync(valuesNightDir, { recursive: true });
      fs.mkdirSync(drawableDir, { recursive: true });
      fs.mkdirSync(layoutDir, { recursive: true });

      // 기기 다크/라이트 모드에 자동으로 맞춰지는 프리뷰 색상 리소스
      fs.writeFileSync(path.join(valuesDir, 'widget_preview_colors.xml'), LIGHT_COLORS_XML);
      fs.writeFileSync(path.join(valuesNightDir, 'widget_preview_colors.xml'), DARK_COLORS_XML);

      for (const [fileName, content] of Object.entries(DRAWABLES)) {
        fs.writeFileSync(path.join(drawableDir, fileName), content);
      }

      for (const [widgetName, layoutXml] of Object.entries(PREVIEW_LAYOUTS)) {
        const snake = toAndroidResourceName(widgetName);
        const previewLayoutName = `widget_preview_${snake}`;
        fs.writeFileSync(path.join(layoutDir, `${previewLayoutName}.xml`), layoutXml);

        const infoPath = path.join(xmlDir, `${snake}_info.xml`);
        if (fs.existsSync(infoPath)) {
          let infoXml = fs.readFileSync(infoPath, 'utf8');
          const isDashboardLarge =
            widgetName === 'DashboardWidget' || widgetName === 'WeeklyTimetableWidget';
          const isDashboardMedium = widgetName === 'DashboardMediumWidget';
          const minResizeAttrs = isDashboardLarge
            ? '\n  android:minResizeWidth="220dp"\n  android:minResizeHeight="180dp"'
            : isDashboardMedium
              ? '\n  android:minResizeWidth="180dp"\n  android:minResizeHeight="100dp"'
              : '\n  android:minResizeWidth="140dp"\n  android:minResizeHeight="48dp"';
          if (!infoXml.includes('android:minResizeHeight=')) {
            infoXml = infoXml.replace(
              'android:initialLayout="@layout/expo_widgets_initial_layout"',
              `android:initialLayout="@layout/expo_widgets_initial_layout"${minResizeAttrs}`,
            );
          }
          if (!infoXml.includes('android:previewLayout=')) {
            infoXml = infoXml.replace(
              'android:initialLayout="@layout/expo_widgets_initial_layout"',
              `android:initialLayout="@layout/expo_widgets_initial_layout"\n  android:previewLayout="@layout/${previewLayoutName}"`,
            );
          }
          fs.writeFileSync(infoPath, infoXml);
        }
      }

      // Android 위젯 버튼("open:...") 클릭 시 앱을 포그라운드로 실행하고 딥링크로 이동하도록
      // 공통 베이스 Provider(MeoreoseoWidgetProvider)를 생성하고 모든 *WidgetProvider.kt에 적용한다.
      const androidPackage =
        (modConfig.android && modConfig.android.package) || 'com.meoreoseo.app';
      const appName = (modConfig.name || '멀어서').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const schemeRaw = modConfig.scheme;
      const scheme = Array.isArray(schemeRaw)
        ? schemeRaw[0] || 'meoreoseo'
        : typeof schemeRaw === 'string' && schemeRaw.length > 0
          ? schemeRaw
          : 'meoreoseo';
      const packageDir = path.join(
        platformRoot,
        'app/src/main/java',
        ...androidPackage.split('.'),
      );
      const shouldSplitDebugVariant = !androidPackage.endsWith('.debug');

      if (fs.existsSync(packageDir)) {
        fs.writeFileSync(
          path.join(packageDir, 'MeoreoseoWidgetProvider.kt'),
          createBaseWidgetProviderKt(androidPackage, scheme),
        );

        const releasePkgDir = path.join(
          platformRoot,
          'app/src/release/java',
          ...androidPackage.split('.'),
        );
        const debugPkg = `${androidPackage}.debug`;
        const debugPkgDir = path.join(
          platformRoot,
          'app/src/debug/java',
          ...debugPkg.split('.'),
        );
        if (shouldSplitDebugVariant) {
          fs.mkdirSync(releasePkgDir, { recursive: true });
          fs.mkdirSync(debugPkgDir, { recursive: true });
        }

        for (const entry of fs.readdirSync(packageDir)) {
          if (!entry.endsWith('WidgetProvider.kt') || entry === 'MeoreoseoWidgetProvider.kt') {
            continue;
          }
          const providerPath = path.join(packageDir, entry);
          const content = fs.readFileSync(providerPath, 'utf8');
          const updated = content.includes('ExpoWidgetsAppWidgetProvider(')
            ? content
                .replace(/import expo\.modules\.widgets\.ExpoWidgetsAppWidgetProvider\r?\n\r?\n?/, '')
                .replace(/ExpoWidgetsAppWidgetProvider\(/g, 'MeoreoseoWidgetProvider(')
            : content;

          if (shouldSplitDebugVariant) {
            // Release sourceSet: 기존 패키지(com.meoreoseo.app)
            fs.writeFileSync(path.join(releasePkgDir, entry), updated);
            // Debug sourceSet: 독립 패키지(com.meoreoseo.app.debug)로 분리해
            // expo prebuild --clean 없이 단일 android/ 폴더에서 Debug/Release 를 모두 빌드할 수 있게 한다.
            const debugContent = updated.replace(
              `package ${androidPackage}`,
              `package ${debugPkg}\n\nimport ${androidPackage}.MeoreoseoWidgetProvider`,
            );
            fs.writeFileSync(path.join(debugPkgDir, entry), debugContent);
            fs.unlinkSync(providerPath);
          } else {
            fs.writeFileSync(providerPath, updated);
          }
        }
      }

      // Debug/Release sourceSet 매니페스트 및 Debug 앱 이름 오버라이드 구성
      const mainManifestPath = path.join(platformRoot, 'app/src/main/AndroidManifest.xml');
      if (shouldSplitDebugVariant && fs.existsSync(mainManifestPath)) {
        const mainManifest = fs.readFileSync(mainManifestPath, 'utf8');
        const receiverRegex = /[ \t]*<receiver\s+android:name="\.([A-Za-z0-9_]+WidgetProvider)"[\s\S]*?<\/receiver>\r?\n?/g;
        const releaseReceivers = [];
        const debugReceivers = [];
        const strippedManifest = mainManifest.replace(receiverRegex, (block, className) => {
          releaseReceivers.push(
            block.replace(`android:name=".${className}"`, `android:name="${androidPackage}.${className}"`).trimEnd(),
          );
          debugReceivers.push(
            block.replace(`android:name=".${className}"`, `android:name="${androidPackage}.debug.${className}"`).trimEnd(),
          );
          return '';
        });

        if (releaseReceivers.length > 0) {
          fs.writeFileSync(mainManifestPath, strippedManifest);

          const releaseDir = path.join(platformRoot, 'app/src/release');
          const debugDir = path.join(platformRoot, 'app/src/debug');
          const debugValuesDir = path.join(debugDir, 'res/values');
          fs.mkdirSync(releaseDir, { recursive: true });
          fs.mkdirSync(debugValuesDir, { recursive: true });

          // Release 에서는 개발 전용 SYSTEM_ALERT_WINDOW 권한도 함께 제거한다.
          const releaseManifest = `<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">\n  <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" tools:node="remove"/>\n  <application>\n${releaseReceivers.join('\n')}\n  </application>\n</manifest>\n`;
          const debugManifest = `<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n  <application>\n${debugReceivers.join('\n')}\n  </application>\n</manifest>\n`;
          fs.writeFileSync(path.join(releaseDir, 'AndroidManifest.xml'), releaseManifest);
          fs.writeFileSync(path.join(debugDir, 'AndroidManifest.xml'), debugManifest);

          const debugStrings = `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <string name="app_name">${appName} (Debug)</string>\n</resources>\n`;
          fs.writeFileSync(path.join(debugValuesDir, 'strings.xml'), debugStrings);
        }
      }

      // android/app/build.gradle 최적화:
      // 1) Debug 독립 applicationIdSuffix ".debug" (prebuild --clean 없이 Debug/Release 공존)
      // 2) 미사용 Hermes 소스맵 합성 생략(hermesFlags = ["-O"])으로 Release 빌드 단축
      const appBuildGradlePath = path.join(platformRoot, 'app/build.gradle');
      if (fs.existsSync(appBuildGradlePath)) {
        let gradle = fs.readFileSync(appBuildGradlePath, 'utf8');
        if (!gradle.includes('hermesFlags = ["-O"]')) {
          gradle = gradle.replace(
            /(\s*autolinkLibrariesWithApp\(\))/,
            '\n    hermesFlags = ["-O"]$1',
          );
        }
        if (shouldSplitDebugVariant && !gradle.includes('applicationIdSuffix ".debug"')) {
          gradle = gradle.replace(
            /(buildTypes\s*\{\s*\r?\n\s*debug\s*\{\s*\r?\n)/,
            '$1            applicationIdSuffix ".debug"\n',
          );
        }
        fs.writeFileSync(appBuildGradlePath, gradle);
      }

      // android/gradle.properties 최적화: JVM 힙 통일(이중 데몬 방지) + 빌드 캐시 활성화
      const gradlePropsPath = path.join(platformRoot, 'gradle.properties');
      if (fs.existsSync(gradlePropsPath)) {
        let props = fs.readFileSync(gradlePropsPath, 'utf8');
        props = props.replace(
          /^org\.gradle\.jvmargs=.*$/m,
          'org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m',
        );
        if (!/^org\.gradle\.caching=/m.test(props)) {
          props = `${props.trimEnd()}\n\n# Enable Gradle build cache across local and CI builds\norg.gradle.caching=true\n`;
        }
        fs.writeFileSync(gradlePropsPath, props);
      }

      return modConfig;
    },
  ]);
};
