/* 도구 줄의 이미지 첨부로 넣은 업로드 상자가 처음 그려질 때 파일 선택 창을 열지(한 번 쓰면 지운다). */

let pickerRequested = false;

export function requestPicker(requested: boolean) {
    pickerRequested = requested;
}

/** 업로드 상자가 처음 그려질 때 부른다. 도구 줄에서 넣은 상자면 true(한 번만). */
export function takePickerRequest() {
    const requested = pickerRequested;
    pickerRequested = false;
    return requested;
}
