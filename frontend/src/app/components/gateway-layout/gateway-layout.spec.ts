import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GatewayLayout } from './gateway-layout';

describe('GatewayLayout', () => {
  let component: GatewayLayout;
  let fixture: ComponentFixture<GatewayLayout>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GatewayLayout],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(GatewayLayout);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
